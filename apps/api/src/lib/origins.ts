/**
 * Explicit CORS/Socket.IO origin configuration.
 *
 * Wildcard deployment origins are deliberately not supported: list every
 * allowed origin in FRONTEND_URL, WEB_APP_URL, CORS_ORIGINS or MOBILE_ORIGINS.
 */

const DEFAULT_DEV_ORIGINS = [
  'http://localhost:3000', // Next.js dev
  'http://localhost:3001', // API dev
  'http://localhost:19000', // Expo dev server
  'http://localhost:19006', // Expo web
  'http://localhost:8081', // Metro bundler
  'exp://localhost:19000', // Expo dev (exp protocol)
];

const parseList = (value?: string): string[] =>
  (value || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

/** Return the normalized, deduplicated set of allowed origins. */
export function getAllowedOrigins(): string[] {
  const configured = [
    process.env.FRONTEND_URL,
    process.env.WEB_APP_URL,
    ...parseList(process.env.CORS_ORIGINS),
    ...parseList(process.env.MOBILE_ORIGINS),
  ];

  // Localhost defaults exist for development only; production is explicit.
  if (process.env.NODE_ENV !== 'production') {
    configured.push(...DEFAULT_DEV_ORIGINS);
  }

  const normalized = configured
    .map((origin) => (origin || '').trim().replace(/\/+$/, ''))
    .filter((origin): origin is string => Boolean(origin));

  return Array.from(new Set(normalized));
}
