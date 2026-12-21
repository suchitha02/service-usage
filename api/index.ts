// Vercel entry point: the same Express app as server/src/index.ts, exported as a serverless handler.
// The built client is served by Vercel's CDN from dist/client; this function only answers /api/*.
import path from 'node:path';
import { createApp, loadClean } from '../server/src/app.js';

const dataFile = process.env.DATA_FILE ?? path.join(process.cwd(), 'data', 'service-usage.json');

export default createApp(loadClean(dataFile));
