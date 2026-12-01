import { SystemMessage, HumanMessage } from 'langchain';
import * as z from 'zod';
import { env } from '../../config/env.js';
import { createOpenRouterChatModel, mapOpenRouterError } from './openrouter.client.js';

const titleSchema = z.object({
    title: z.string().min(3).max(80).regex(/^[A-Za-z0-9 ]+$/),
});

const TITLE_SYSTEM_PROMPT = `You have to generate a title of length between 3 to 6 words.
You have to follow these 5 rules while generating the title:
1. The title should be relevant to the content of the conversation.
2. The title should be based on the user's first message.
3. The title should be in English language.
4. The title should be in Title Case format.
5. The title should not contain any special characters or punctuation marks.`;

function sanitizeTitle(rawTitle, fallbackInput) {
    const cleaned = String(rawTitle ?? '')
        .replace(/[^A-Za-z0-9 ]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 80)
        .trim();

    if (cleaned.length >= 3) {
        return cleaned;
    }

    const fallback = String(fallbackInput ?? '')
        .replace(/[^A-Za-z0-9 ]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .split(' ')
        .slice(0, 6)
        .join(' ')
        .slice(0, 80)
        .trim();

    return fallback.length >= 3 ? fallback : 'New Conversation';
}

/**
 * Generate a concise 3-6 word Title Case conversation title using OPENROUTER_TITLE_MODEL.
 * Never falls back to OPENROUTER_MODEL; if the title model is unconfigured or fails, logs the error and returns a safe fallback title.
 * @param {string} message
 * @returns {Promise<string>}
 */
export const generateTitle = async (message) => {
    if (!env.openrouterTitleModel) {
        console.error('OPENROUTER_TITLE_MODEL is not configured; using fallback conversation title.');
        return sanitizeTitle('', message);
    }

    let model;
    try {
        model = createOpenRouterChatModel({
            model: env.openrouterTitleModel,
            envVarName: 'OPENROUTER_TITLE_MODEL',
            streaming: false,
        });
    } catch (error) {
        console.error('Title model initialization failed; using fallback title:', mapOpenRouterError(error).message);
        return sanitizeTitle('', message);
    }

    const promptMessages = [
        new SystemMessage(TITLE_SYSTEM_PROMPT),
        new HumanMessage(message),
    ];

    try {
        const structuredModel = model.withStructuredOutput(titleSchema, {
            method: 'functionCalling',
        });
        const titleResponse = await structuredModel.invoke(promptMessages);
        return sanitizeTitle(titleResponse?.title, message);
    } catch (structuredError) {
        try {
            // Many compact models (e.g. liquid/lfm3-1.7b:free) do not support tool-based structured output.
            const fallbackResponse = await model.invoke([
                new SystemMessage(`${TITLE_SYSTEM_PROMPT}\nRespond with ONLY the title text and nothing else.`),
                new HumanMessage(message),
            ]);
            return sanitizeTitle(fallbackResponse?.text ?? fallbackResponse?.content, message);
        } catch (fallbackError) {
            const mappedError = mapOpenRouterError(fallbackError ?? structuredError);
            console.error(
                `Title generation failed for model "${env.openrouterTitleModel}" (${mappedError.statusCode}):`,
                mappedError.message,
            );
            return sanitizeTitle('', message);
        }
    }
};
