/**
 * Real tests for the central environment loader.
 */
import { getEnv, getJwtSecret } from '../lib/env';

describe('lib/env', () => {
  it('returns a process value when present', () => {
    expect(getEnv('JWT_SECRET')).toBe(process.env.JWT_SECRET);
  });

  it('returns the fallback when the variable is absent', () => {
    expect(getEnv('MINDPAL_TEST_MISSING_VAR', 'fallback')).toBe('fallback');
  });

  it('uses the configured JWT secret', () => {
    expect(getJwtSecret()).toBe(process.env.JWT_SECRET);
  });

  it('provides a development fallback only outside production', () => {
    const original = process.env.NODE_ENV;
    delete process.env.JWT_SECRET;
    process.env.NODE_ENV = 'development';
    try {
      expect(getJwtSecret()).toBe('dev-only-jwt-secret-change-me');
    } finally {
      process.env.NODE_ENV = original;
      process.env.JWT_SECRET = 'test-jwt-secret-key-for-testing-only';
    }
  });
});
