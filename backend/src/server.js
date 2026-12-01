import app from './app.js';
import { connectDatabase } from './config/db.js';
import { env } from './config/env.js';

try {
    if (!env.openrouterApiKey || !env.openrouterModel) {
        console.warn('Warning: OPENROUTER_API_KEY or OPENROUTER_MODEL is not configured. Chat AI endpoints will return 503 until configured in backend/.env.');
    }
    if (!env.openrouterTitleModel) {
        console.warn('Warning: OPENROUTER_TITLE_MODEL is not configured. New conversations will use fallback titles until configured in backend/.env.');
    }
    await connectDatabase();
    await new Promise((resolve, reject) => {
        const server = app.listen(env.port, () => resolve(server));
        server.once('error', reject);
    });
    console.log(`Astra AI API listening on port ${env.port}`);
} catch (error) {
    console.error('Unable to start the Astra AI API', error);
    process.exitCode = 1;
}