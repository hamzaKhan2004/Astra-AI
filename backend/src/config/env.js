import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });

const requiredSecrets = [ 'ACCESS_TOKEN_SECRET', 'REFRESH_TOKEN_SECRET' ];

for (const secretName of requiredSecrets) {
    if (!process.env[ secretName ] || process.env[ secretName ].length < 32) {
        throw new Error(`${secretName} must be set to at least 32 characters`);
    }
}

if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI must be set');
}

const refreshTokenTtl = Number.parseInt(process.env.REFRESH_TOKEN_TTL ?? '604800', 10);

if (!Number.isSafeInteger(refreshTokenTtl) || refreshTokenTtl <= 0) {
    throw new Error('REFRESH_TOKEN_TTL must be a positive integer number of seconds');
}

const openrouterApiKey = process.env.OPENROUTER_API_KEY?.trim() ?? '';
const openrouterBaseUrl = process.env.OPENROUTER_BASE_URL?.trim() || 'https://openrouter.ai/api/v1';
const openrouterModel = process.env.OPENROUTER_MODEL?.trim() ?? '';
const openrouterTitleModel = process.env.OPENROUTER_TITLE_MODEL?.trim() ?? '';
const openrouterModelAllowList = (process.env.OPENROUTER_MODEL_ALLOW_LIST ?? '')
    .split(',')
    .map((modelId) => modelId.trim())
    .filter(Boolean);

if (openrouterModelAllowList.length > 0 && openrouterModel && !openrouterModelAllowList.includes(openrouterModel)) {
    throw new Error('OPENROUTER_MODEL must be included in OPENROUTER_MODEL_ALLOW_LIST');
}

/**
 * @type {Readonly<{
 *   mongoUri: string,
 *   port: number,
 *   nodeEnv: string,
 *   accessTokenSecret: string,
 *   refreshTokenSecret: string,
 *   refreshTokenTtl: number,
 *   openrouterApiKey: string,
 *   openrouterBaseUrl: string,
 *   openrouterModel: string,
 *   openrouterTitleModel: string,
 *   openrouterModelAllowList: readonly string[],
 *   openrouterSiteUrl: string,
 *   openrouterAppName: string
 * }>}
 */
export const env = Object.freeze({
    mongoUri: process.env.MONGO_URI,
    port: Number.parseInt(process.env.PORT ?? '5001', 10),
    nodeEnv: process.env.NODE_ENV ?? 'development',
    accessTokenSecret: process.env.ACCESS_TOKEN_SECRET,
    refreshTokenSecret: process.env.REFRESH_TOKEN_SECRET,
    refreshTokenTtl,
    openrouterApiKey,
    openrouterBaseUrl,
    openrouterModel,
    openrouterTitleModel,
    openrouterModelAllowList: Object.freeze(openrouterModelAllowList),
    openrouterSiteUrl: process.env.OPENROUTER_SITE_URL?.trim() ?? '',
    openrouterAppName: process.env.OPENROUTER_APP_NAME?.trim() || 'Astra AI',
});
