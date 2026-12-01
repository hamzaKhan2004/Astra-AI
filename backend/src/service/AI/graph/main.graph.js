import { StateGraph, START } from '@langchain/langgraph';
import * as z from 'zod';
import { AIMessage, SystemMessage, ToolMessage } from 'langchain';
import { mainAgentPrompt } from '../prompts/system.prompt.js';
import { env } from '../../../config/env.js';
import { createAssistantMessage, createToolMessage } from '../../../DAO/message.dao.js';
import { upsertContextTool, readContextTool } from '../tools/context.tool.js';
import * as ContextDAO from '../../../DAO/context.dao.js';
import { createOpenRouterChatModel, mapOpenRouterError } from '../openrouter.client.js';
import AppError from '../../../utils/AppError.js';

const tools = [ upsertContextTool, readContextTool ];
const toolsByName = {
    [ upsertContextTool.name ]: upsertContextTool,
    [ readContextTool.name ]: readContextTool,
};

let cachedModelName = null;
let cachedPlainModel = null;
let cachedBoundModel = null;

function getChatModels() {
    if (!cachedPlainModel || cachedModelName !== env.openrouterModel) {
        cachedPlainModel = createOpenRouterChatModel({
            model: env.openrouterModel,
            envVarName: 'OPENROUTER_MODEL',
            streaming: true,
        });
        cachedBoundModel = cachedPlainModel.bindTools(tools);
        cachedModelName = env.openrouterModel;
    }
    return { plainModel: cachedPlainModel, boundModel: cachedBoundModel };
}

function isUnsupportedToolCallingError(error) {
    const err = /** @type {Record<string, any>} */ (error ?? {});
    const status = err.status ?? err.statusCode ?? err.response?.status ?? err.cause?.status;
    const message = String(err.message ?? '').toLowerCase();
    return (status === 400 || status === 404 || status === 422)
        && (message.includes('tool') || message.includes('function') || message.includes('support'));
}

async function streamModelResponse(runnable, promptMessages, onToken) {
    let aiFullMessage = null;
    const stream = await runnable.stream(promptMessages);

    for await (const chunk of stream) {
        for (const block of chunk.contentBlocks ?? []) {
            if (block.type === 'text' && block.text) {
                onToken(block.text);
            }
        }
        aiFullMessage = aiFullMessage ? aiFullMessage.concat(chunk) : chunk;
    }

    return aiFullMessage;
}

const LLMNode = async (state) => {
    const { plainModel, boundModel } = getChatModels();
    const userContexts = await ContextDAO.listUserContexts(state.userId);
    const promptMessages = [
        new SystemMessage(mainAgentPrompt({ userContext: userContexts })),
        ...state.messages,
    ];

    let aiFullMessage = null;
    let emittedAnyToken = false;
    const trackAndEmitToken = (token) => {
        emittedAnyToken = true;
        state.onToken(token);
    };

    try {
        aiFullMessage = await streamModelResponse(boundModel, promptMessages, trackAndEmitToken);
    } catch (error) {
        if (!emittedAnyToken && isUnsupportedToolCallingError(error)) {
            console.warn(
                `Model "${env.openrouterModel}" rejected tool-calling parameters; retrying without tools.`,
            );
            try {
                aiFullMessage = await streamModelResponse(plainModel, promptMessages, trackAndEmitToken);
            } catch (retryError) {
                throw mapOpenRouterError(retryError);
            }
        } else {
            throw mapOpenRouterError(error);
        }
    }

    const toolCalls = aiFullMessage?.tool_calls ?? [];
    const textContent = aiFullMessage?.text ?? '';

    if (!aiFullMessage || (!textContent.trim() && toolCalls.length === 0)) {
        throw new AppError(502, 'OpenRouter returned an empty response.');
    }

    const assistantMessage = await createAssistantMessage({
        conversationId: state.conversationId,
        content: textContent,
        toolCalls: toolCalls.map((toolCall) => ({
            toolName: toolCall.name,
            arguments: toolCall.args,
            tool_id: toolCall.id,
        })),
        model: env.openrouterModel,
    });

    state.onComplete(assistantMessage._id);

    return {
        messages: [
            ...state.messages,
            new AIMessage({
                content: aiFullMessage.content,
                ...(toolCalls.length > 0 && { tool_calls: toolCalls }),
            }),
        ],
        onToken: state.onToken,
        onComplete: state.onComplete,
        conversationId: state.conversationId,
        userId: state.userId,
    };
};

const ToolNode = async (state) => {
    const lastMessage = state.messages[ state.messages.length - 1 ];
    const toolCalls = lastMessage.tool_calls || [];

    const results = await Promise.all(
        toolCalls.map(async (toolCall) => {
            const toolInstance = toolsByName[ toolCall.name ];
            if (!toolInstance) {
                return new ToolMessage({
                    content: `Unknown tool "${toolCall.name}"`,
                    tool_call_id: toolCall.id,
                    name: toolCall.name,
                });
            }

            return await toolInstance.invoke(toolCall, {
                context: {
                    userId: state.userId,
                },
            });
        }),
    );

    await Promise.all(
        results.map(async (toolMessage) => {
            await createToolMessage({
                conversationId: state.conversationId,
                toolName: toolMessage.name,
                tool_id: toolMessage.tool_call_id,
                content: typeof toolMessage.content === 'string'
                    ? toolMessage.content
                    : JSON.stringify(toolMessage.content),
            });
        }),
    );

    return {
        ...state,
        messages: [ ...state.messages, ...results ],
    };
};

const graphState = z.object({
    messages: z.array(z.any()),
    onToken: z.function(),
    onComplete: z.function(),
    conversationId: z.string(),
    userId: z.string(),
});

const graph = new StateGraph(graphState)
    .addNode('LLMNode', LLMNode)
    .addNode('ToolNode', ToolNode)
    .addEdge(START, 'LLMNode')
    .addEdge('ToolNode', 'LLMNode')
    .addConditionalEdges(
        'LLMNode',
        (state) => {
            const lastMessage = state.messages[ state.messages.length - 1 ];
            const hasToolCalls = (lastMessage.tool_calls || []).length > 0;
            return hasToolCalls ? 'ToolNode' : '__end__';
        },
        [ 'ToolNode', '__end__' ],
    )
    .compile();

export default graph;
