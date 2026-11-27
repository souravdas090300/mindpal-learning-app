# Dockerfile for Backend API
# Build from the MONOREPO ROOT so npm ci can use the root package-lock.json:
#   docker build -f apps/api/Dockerfile .
# The compose service uses `context: .` for the same reason.

FROM node:22-alpine

# OpenSSL is required by Prisma. Create an unprivileged runtime user up front.
RUN apk add --no-cache openssl \
  && addgroup -S nodejs \
  && adduser -S -G nodejs nodejs

WORKDIR /app

# npm ci needs every workspace manifest plus the root lockfile.
COPY package.json package-lock.json ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY apps/mobile/package.json ./apps/mobile/package.json
RUN npm ci --no-audit --no-fund

# Only the API workspace sources are needed for the build.
COPY apps/api/prisma ./apps/api/prisma
COPY apps/api/tsconfig.json ./apps/api/tsconfig.json
COPY apps/api/src ./apps/api/src
# scripts are defined in the workspace package.json, so run from the workspace.
RUN npm run build --workspace=api

WORKDIR /app/apps/api

ENV NODE_ENV=production
# Configurable via PORT at runtime; compose overrides this with 3001.
ENV PORT=8080
EXPOSE 8080

# Health check (keep in sync with the API route).
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s \
  CMD node -e "require('http').get('http://localhost:' + process.env.PORT + '/api/health', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)}).on('error', () => process.exit(1))"

USER nodejs

CMD ["node", "dist/index.js"]
