const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });
const env = process.env;
const production = env.NODE_ENV === 'production';

if (production && !env.JWT_SECRET) throw new Error('JWT_SECRET must be set in production');

module.exports = {
  production,
  port: Number(env.PORT) || 4000,
  databaseUrl: env.DATABASE_URL || '',
  databaseCa: (env.DATABASE_CA_CERT || '').replace(/\\n/g, '\n'),
  // Used only when DATABASE_URL is empty (local development and tests).
  pgliteDir: env.PGLITE_DIR ?? path.join(__dirname, 'data', 'pg'),
  jwtSecret: env.JWT_SECRET || 'dev-only-secret',
  sarvamKey: env.SARVAM_API_KEY || '',
  sarvamModel: env.SARVAM_MODEL || 'sarvam-105b',
  ocrLanguage: env.SARVAM_OCR_LANGUAGE || 'en-IN',
  ocrPollMs: 3000,
  demoFaults: env.DEMO_FAULTS === 'true',
  seedDemo: env.SEED_DEMO === 'true',
  seedPassword: env.SEED_PASSWORD || '',
  limits: {
    fileBytes: 15 * 1024 * 1024,
    zipBytes: 60 * 1024 * 1024,
    filesPerRequest: 20,
    pdfPages: 60,
    pdfsPerClient: 50,
  },
  worker: {
    concurrency: Number(env.WORKER_CONCURRENCY) || 3,
    perFirm: Number(env.WORKER_PER_FIRM) || 2,
    maxAttempts: 3,
    pollMs: 1000,
    backoffMs: Number(env.RETRY_BACKOFF_MS ?? 5000),
    staleMinutes: 10,
  },
  cache: { ttlMs: 10 * 60 * 1000, maxEntries: 500 },
};
