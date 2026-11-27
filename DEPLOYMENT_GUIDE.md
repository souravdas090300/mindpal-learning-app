# Deployment guide

This monorepo contains the Express API (`apps/api`), Next.js web app (`apps/web`) and Expo mobile app (`apps/mobile`). Deploy from the repository root so the shared `package-lock.json` is authoritative. Use Node.js 22 or newer: the patched releases of OpenAI, Google Auth and Supabase require it.

## 1. Rotate credentials first

Read [SECURITY_NOTICE.md](./SECURITY_NOTICE.md) before deploying. Environment files in older commits must be treated as compromised, even though they are now untracked and ignored.

## 2. Environment variables

Use the tracked `*.env.example` files as templates. Never commit a filled-in `.env` or `.env.local`.

API service (server-only):

- `DATABASE_URL` — Postgres connection string
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` — required; the server never uses the public anon key
- `JWT_SECRET` — long random value in production
- `FRONTEND_URL` / `WEB_APP_URL` — public web URL, used for OAuth redirects, links and emails
- `CORS_ORIGINS` / `MOBILE_ORIGINS` — optional comma-separated browser origins in addition to `FRONTEND_URL` / `WEB_APP_URL`
- At least one AI key: `GOOGLE_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `DEEPSEEK_API_KEY`
- Optional: `PINECONE_API_KEY`, `PINECONE_INDEX`, Google OAuth and SMTP/Gmail settings

Web service (public values are embedded in the bundle):

- `NEXT_PUBLIC_API_URL`
- `NEXT_PUBLIC_APP_URL`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — row-level security protects data accessed with this browser key

Mobile app:

- `EXPO_PUBLIC_API_URL`
- Google sign-in client IDs

The API accepts browser requests with an `Origin` header only from the configured allowlist. Requests without an `Origin` header (native clients, server-to-server calls and probes) are allowed and protected routes still require a bearer JWT.

## 3. Database schema and RLS

1. Deploy the API version that reads `SUPABASE_SERVICE_ROLE_KEY`.
2. Apply [`apps/api/prisma/COMPLETE_SCHEMA.sql`](./apps/api/prisma/COMPLETE_SCHEMA.sql) in the Supabase SQL Editor or with `psql`. It is idempotent and enables RLS on all application tables.
3. In the Supabase dashboard, confirm RLS is enabled and remove any permissive `anon` / `authenticated` policies left over from earlier setup.

Do not enable RLS while an older API instance is still using the public anon key as a server credential; it will lose database access.

## 4. Build and test locally

```bash
npm ci
npm run build
npm test
cd apps/mobile && npm run typecheck
```

For Docker Compose, set `POSTGRES_PASSWORD` in the shell or root `.env`, then run:

```bash
docker compose up --build
docker compose config
```

Health checks are `GET /health` and `GET /api/health`. Protected endpoints must return `401` without a token.

## 5. Hosting

- **Render**: use `render.yaml`. Set every `sync: false` value in the dashboard, especially `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET` and AI keys.
- **Vercel**: use `vercel.json`. Set `NEXT_PUBLIC_*` values in the Vercel project before building.
- **GitHub Actions**: `.github/workflows/deploy.yml` installs with `npm ci`, builds, tests, and only deploys on `main` when the relevant secrets are configured.

The rate limiter is in-memory and intentionally dependency-free. If the API is scaled to multiple instances, replace it with a shared store (for example Redis) so limits apply across instances.

## 6. Post-deploy verification

- `GET /health` returns 200.
- `GET /api/analytics/overview` without a token returns 401.
- Public share links remain readable; `expiresInDays` greater than 30 is rejected.
- Google OAuth callback rejects mismatched state cookies.
- No provider keys or JWT secret appear in client bundles, logs or tracked files.
