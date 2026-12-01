import { ChatOpenAI } from '@langchain/openai';
import { env } from '../../config/env.js';
import AppError from '../../utils/AppError.js';

/**
 * Validate that OpenRouter credentials and the specified model are configured.
 * @param {string} [model]
 * @param {string} [envVarName]
 * @returns {string} The resolved model identifier.
 * @throws {AppError} When OPENROUTER_API_KEY or the target model env var is missing.
 */
export function assertOpenRouterConfigured(model = env.openrouterModel, envVarName = 'OPENROUTER_MODEL') {
    if (!env.openrouterApiKey) {
        throw new AppError(
            503,
            'OpenRouter API key is not configured. Set OPENROUTER_API_KEY in backend/.env.',
        );
    }

    if (!model) {
        throw new AppError(
            503,
            `OpenRouter model is not configured. Set ${envVarName} in backend/.env.`,
        );
    }

    return model;
}

/**
 * Create a LangChain ChatOpenAI client configured for OpenRouter's Chat Completions API.
 * @param {{ model: string, envVarName?: string, streaming?: boolean, temperature?: number, maxTokens?: number }} options
 * @returns {ChatOpenAI}
 */
export function createOpenRouterChatModel(options) {
    const {
        model,
        envVarName = 'OPENROUTER_MODEL',
        streaming = true,
        temperature,
        maxTokens,
    } = options ?? {};

    const resolvedModel = assertOpenRouterConfigured(model, envVarName);

    return new ChatOpenAI({
        model: resolvedModel,
        apiKey: env.openrouterApiKey,
        streaming,
        maxRetries: 1,
        useResponsesApi: false,
        ...(temperature !== undefined && { temperature }),
        ...(maxTokens !== undefined && { maxTokens }),
        configuration: {
            baseURL: env.openrouterBaseUrl,
            defaultHeaders: {
                'X-Title': env.openrouterAppName,
                ...(env.openrouterSiteUrl && { 'HTTP-Referer': env.openrouterSiteUrl }),
            },
        },
    });
}

/**
 * Translate OpenRouter / OpenAI SDK errors into operational AppError instances.
 * @param {unknown} error
 * @returns {AppError}
 */
export function mapOpenRouterError(error) {
    if (error instanceof AppError) {
        return error;
    }

    const err = /** @type {Record<string, any>} */ (error ?? {});
    const status = err.status ?? err.statusCode ?? err.response?.status ?? err.cause?.status;
    const message = typeof err.message === 'string' ? err.message : '';

    if (status === 401 || status === 403) {
        return new AppError(502, 'OpenRouter authentication failed. Verify OPENROUTER_API_KEY.');
    }

    if (status === 402) {
        return new AppError(502, 'OpenRouter account has insufficient credits for this request.');
    }

    if (status === 429) {
        return new AppError(429, 'OpenRouter rate limit exceeded. Please try again shortly.');
    }

    if (status === 400 || status === 404 || status === 422) {
        return new AppError(400, message || 'OpenRouter rejected the configured model or request parameters.');
    }

    if (status >= 500 || err.code === 'ECONNRESET' || err.code === 'ETIMEDOUT' || err.code === 'ENOTFOUND') {
        return new AppError(502, 'OpenRouter service is temporarily unavailable. Please try again.');
    }

    return new AppError(502, message || 'Unexpected error communicating with OpenRouter.');
}
