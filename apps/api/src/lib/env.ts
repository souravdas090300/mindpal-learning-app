/**
 * Central environment loader.
 *
 * Import this module before any other module that reads `process.env`.
 * The path is resolved relative to this file so it works both from the
 * TypeScript source (src/lib) and the compiled output (dist/lib).
 */
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

/** Get a config value, preferring the process environment. */
export function getEnv(name: string, fallback = ''): string {
  return process.env[name] ?? fallback;
}

/**
 * JWT signing secret. A development fallback keeps local onboarding easy,
 * but production must always provide an explicit secret.
 */
export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set in production');
  }
  return 'dev-only-jwt-secret-change-me';
}
