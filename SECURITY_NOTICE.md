# Security notice — credential rotation required

Date: 2026-11-26

## What happened

Earlier commits in this repository contained real-looking credentials in environment files and setup documentation (for example `apps/api/.env.development`, `apps/api/.env.production`, `apps/api/.env.dev`, `apps/api/.env.prod`, `apps/api/.env.test`, `docs/SETUP.md`, and `PINECONE_SETUP.md`). Those files were later deleted or replaced with placeholders, **but the values are still recoverable from Git history**. An earlier `SECURITY_NOTICE.md` in history said the same thing; it was removed without resolving the underlying exposure.

Removing a file from the current tree or adding it to `.gitignore` does **not** invalidate a credential. Treat every value that ever appeared in history as compromised.

## Required immediate actions

Rotate **every** credential that may have been committed, and update it everywhere it is consumed (local `.env`, Render/Vercel dashboard, GitHub Actions secrets, EAS, etc.):

- [ ] `DATABASE_URL` / Postgres password
- [ ] `JWT_SECRET` (and force all users to sign in again)
- [ ] Supabase `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, project URL/API keys
- [ ] Google OAuth client secret and Google/Gemini API key
- [ ] OpenAI, Anthropic, DeepSeek, and Groq API keys
- [ ] Pinecone API key
- [ ] SMTP / Gmail app password and any `ETHEREAL_*` credentials
- [ ] Any other value that followed the `*_KEY`, `*_SECRET`, `*_TOKEN`, or `*_PASSWORD` naming pattern in an old env file

After rotating, confirm no live value remains in tracked files:

```powershell
git grep -l -I -E 'AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9]{20,}|pcsk_[A-Za-z0-9_-]{20,}|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}'
```

## Supabase / RLS

The codebase enables Row Level Security on every application table in `apps/api/prisma/COMPLETE_SCHEMA.sql` and uses the server-only `SUPABASE_SERVICE_ROLE_KEY`. Verify in the Supabase dashboard that:

1. RLS is enabled on all application tables.
2. No permissive `anon` / `authenticated` policies were left over from earlier setup.
3. The app's API deployment receives `SUPABASE_SERVICE_ROLE_KEY` and does **not** receive a browser-exposed key as a server credential.

Apply the canonical SQL **after** deploying the API version that uses the service-role key; otherwise an older API instance using the anon key will lose database access.

## Git history purge (optional but recommended)

Rotation is the security control that matters. Purging history reduces future accidental exposure but requires coordination:

```bash
git filter-repo --invert-paths --path apps/api/.env.development --path apps/api/.env.production --path apps/api/.env.dev --path apps/api/.env.prod --path apps/api/.env.test --path docs/SETUP.md --path PINECONE_SETUP.md
git push --force --all
git push --force --tags
```

Warn every collaborator to re-clone; ask GitHub/GitLab support to remove cached views and forks if the repository was public. Do not do this without agreeing on a force-push window with the team.

## Local files

Ignored files such as `apps/api/.env`, `apps/web/.env*`, and `apps/mobile/.env` may still contain live credentials on this machine. They are not tracked by Git; never attach them to issues, tickets, or chat, and do not bake them into Docker images or client bundles.

## Dependency audit status

`npm audit --omit=dev` currently reports **0 critical, 4 high, 13 moderate** advisories (17 total). The remaining findings are:

- Prisma 6.x CLI tooling (`prisma`, `@prisma/config`, `deepmerge-ts`, `effect`). This is a dev-only dependency; the advisories concern recursive config merging and ReDoS while parsing local schema/config files. Clearing them requires a Prisma 7 major migration, so it is deliberately deferred instead of risking the production client.
- Expo SDK 54 packages (`expo`, `expo-auth-session`, `expo-constants`, `expo-linking`, plus transitive Expo CLI packages). Fixing these requires an Expo SDK major upgrade.

All production dependencies used by the deployed API and web app were upgraded to patched releases, and root `overrides` force patched versions of transitive packages where a compatible fix exists. Re-run `npm audit --omit=dev` after any dependency change, and plan the Prisma/Expo major upgrades separately.
