/**
 * Small in-memory fixed-window rate limiter.
 *
 * State is per process (no new dependencies). In tests the limiter is a
 * pass-through so requests stay deterministic and no state is accumulated.
 */
import { createHash } from 'crypto';
import { NextFunction, Request, RequestHandler, Response } from 'express';
import { AuthRequest } from '../lib/auth';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const GENERIC_MESSAGE = 'Too many requests. Please try again later.';

interface RateLimitOptions {
  /** Length of the fixed window in milliseconds. */
  windowMs: number;
  /** Requests allowed per key within a window. */
  max: number;
  /** Namespace for bucket keys. */
  keyPrefix: string;
  /** Optional extra identifier (account id, email, token, ...) to scope the key. */
  keyFromRequest?: (req: Request) => string | undefined;
}

interface Bucket {
  count: number;
  resetAt: number;
}

const hashKeyPart = (value: string): string =>
  createHash('sha256').update(value).digest('hex').slice(0, 32);

export function createRateLimiter({
  windowMs,
  max,
  keyPrefix,
  keyFromRequest,
}: RateLimitOptions): RequestHandler {
  // No buckets and no bookkeeping at all while running tests.
  if (process.env.NODE_ENV === 'test') {
    return (_req: Request, _res: Response, next: NextFunction) => next();
  }

  const buckets = new Map<string, Bucket>();

  return (req: Request, res: Response, next: NextFunction) => {
    if (process.env.NODE_ENV === 'test') return next();

    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const field = keyFromRequest?.(req);
    // Hash identifiers so raw emails/tokens never sit in memory as map keys.
    const key = `${keyPrefix}:${hashKeyPart(ip)}${field ? `:${hashKeyPart(field)}` : ''}`;
    const now = Date.now();

    // Bound memory growth if a process sees many unique keys.
    if (buckets.size > 10_000) {
      for (const [bucketKey, bucket] of buckets) {
        if (bucket.resetAt <= now) buckets.delete(bucketKey);
      }
    }

    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - bucket.count)));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)));

    if (bucket.count > max) {
      res.setHeader(
        'Retry-After',
        String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)))
      );
      return res.status(429).json({ error: GENERIC_MESSAGE });
    }

    next();
  };
}

/** Broad limit for credential-handling endpoints, keyed by IP. */
export const authLimiter = createRateLimiter({
  windowMs: 15 * MINUTE,
  max: 10,
  keyPrefix: 'auth',
});

/** Tighter limit for password-reset flows, additionally keyed by email/token. */
export const passwordResetLimiter = createRateLimiter({
  windowMs: HOUR,
  max: 5,
  keyPrefix: 'password-reset',
  keyFromRequest: (req) => {
    const value = req.body?.email ?? req.body?.token ?? req.query?.token;
    return typeof value === 'string' ? value.trim().toLowerCase() : undefined;
  },
});

/** Limit for endpoints that consume paid AI resources, keyed by user. */
export const aiLimiter = createRateLimiter({
  windowMs: HOUR,
  max: 30,
  keyPrefix: 'ai',
  keyFromRequest: (req) => {
    const authReq = req as AuthRequest;
    return authReq.user?.userId ?? authReq.userId;
  },
});
