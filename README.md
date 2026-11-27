# 🧠 MindPal — AI-Powered Learning Platform

Transform documents into interactive learning with AI summaries, auto-generated flashcards, spaced repetition, and collaborative study rooms.

## Stack

| App | Location | Notes |
| --- | --- | --- |
| Web | `apps/web` | Next.js 15 (App Router), React 19, TypeScript |
| API | `apps/api` | Express 5, TypeScript, Prisma, Socket.IO |
| Mobile | `apps/mobile` | Expo / React Native |

AI providers: Google Gemini (default), OpenAI, Anthropic Claude, and DeepSeek. Database: PostgreSQL via Supabase (or local PostgreSQL in Docker).

## Prerequisites

- Node.js 22+ and npm (several patched dependencies require Node 22)
- A PostgreSQL database (Supabase project recommended)
- At least one AI provider API key (Gemini is free)
- Docker Compose (optional, for local containers)

## Quick start

```bash
git clone <your-repo-url>
cd mindpal-learning-app
npm ci
```

### 1. Configure environment variables

Copy the examples and fill in your own values. All tracked values are placeholders; never commit real credentials.

```bash
cp .env.example apps/api/.env          # API settings
cp apps/web/.env.example apps/web/.env.local
cp apps/mobile/.env.example apps/mobile/.env
```

The most important settings are `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (server-side only — the anon key must never be used as a server credential), `JWT_SECRET`, at least one AI key, and `NEXT_PUBLIC_API_URL` for the web app. See [.env.example](./.env.example), [apps/api/.env.example](./apps/api/.env.example), [apps/web/.env.example](./apps/web/.env.example), and [apps/mobile/.env.example](./apps/mobile/.env.example) for the full lists (including email and Google OAuth variables).

Read [SECURITY_NOTICE.md](./SECURITY_NOTICE.md) before deploying: credentials were exposed in earlier Git history and must be rotated.

### 2. Apply the database schema

The canonical schema is **[apps/api/prisma/COMPLETE_SCHEMA.sql](./apps/api/prisma/COMPLETE_SCHEMA.sql)**. Run it in your Supabase SQL Editor (or with `psql`) before starting the app. For a local PostgreSQL container you can instead set `DATABASE_URL` to point at it and run `cd apps/api && npm run db:push`.

### 3. Run locally

```bash
npm run dev          # API on :3001, web on :3000
npm run dev:mobile   # optional Expo app
```

Useful routes: `/login`, `/signup`, `/dashboard`, `/dashboard/review` (spaced repetition), `/analytics`, `/study-rooms`, `/profile`, `/forgot-password`, `/reset-password`. API health checks: `/api/health` and `/health`.

Alternatively, with Docker Compose (builds the API and the Next.js standalone image):

```bash
docker compose up --build
```

Compose starts PostgreSQL (`:5432`), the API (`:3001`) and the web app (`:3000`). Set `POSTGRES_PASSWORD` in the shell or root `.env` first — there is no default password. By default the API uses the local PostgreSQL service; set `DATABASE_URL` in your shell or root `.env` to use Supabase instead.

## Testing

```bash
npm test             # API and web Jest suites
```

The API and web suites are deterministic and do not require live provider credentials. Mobile is typechecked separately with `cd apps/mobile && npm run typecheck`.

## Deployment configuration

- `render.yaml` — Render Blueprint for the API and web services. Set all `sync: false` values (database, Supabase service role, JWT, AI keys, OAuth, email, CORS origins) in the Render dashboard. `FRONTEND_URL` and `WEB_APP_URL` resolve to the web service URL.
- `vercel.json` — builds the web app from the monorepo root with `npm run build:web`. Configure `NEXT_PUBLIC_API_URL` (and the Supabase public values) in the Vercel project.
- `.github/workflows/deploy.yml` — CI installs with `npm ci`, builds, and runs tests. On `main`, deploy jobs run only when the `VERCEL_TOKEN` / `VERCEL_ORG_ID` / `VERCEL_PROJECT_ID` or `RENDER_DEPLOY_HOOK_URL` secrets are configured.
- `apps/api/Dockerfile` and `apps/web/Dockerfile` — container builds; the web image serves `.next/standalone/server.js`.

Environment variables are never stored in this repository as real values.

## Documentation

- [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md) — deployment and post-deploy verification
- [SECURITY_NOTICE.md](./SECURITY_NOTICE.md) — credential rotation and RLS checklist
- [ARCHITECTURE.md](./ARCHITECTURE.md) — system overview
- [apps/api/prisma/COMPLETE_SCHEMA.sql](./apps/api/prisma/COMPLETE_SCHEMA.sql) — canonical database schema

## License

MIT — see [LICENSE](./LICENSE).
