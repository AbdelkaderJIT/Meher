# The image Render builds and runs ("Docker" language). Guide: docs/deployment.md.
# No secret and no database is needed to build it.
FROM node:24-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 NPM_CONFIG_UPDATE_NOTIFIER=false
# Prisma needs OpenSSL to change the tables; the slim image does not have it.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

FROM base AS build
# The packages first, so that Docker keeps them when only the code changes.
# Installing them also generates the Prisma client, hence these files.
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
COPY src/lib ./src/lib
RUN npm ci --include=dev
COPY . .
RUN npm run build && rm -rf .next/cache

FROM base
# Render gives its own PORT; this one is for a local run.
ENV NODE_ENV=production PORT=10000
COPY --from=build --chown=node:node /app ./
USER node
EXPOSE 10000
# The tables are created or updated at each start (most times there is nothing to do):
# the free plan of Render has no step before the start.
# "node" and not "npm start": npm prints an error each time the service is stopped.
CMD ["sh", "-c", "npx prisma migrate deploy && exec node node_modules/next/dist/bin/next start"]
