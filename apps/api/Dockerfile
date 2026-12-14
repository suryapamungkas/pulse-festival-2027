# syntax=docker/dockerfile:1

FROM node:22-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
ENV HUSKY=0
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && corepack enable \
  && corepack prepare pnpm@12.25.1 --activate
WORKDIR /app

FROM base AS builder
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml turbo.json ./
COPY packages/config/package.json packages/config/
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/

RUN pnpm install --frozen-lockfile --filter @pulse/api... --filter @pulse/shared...

COPY packages/config packages/config
COPY packages/shared packages/shared
COPY apps/api apps/api

RUN pnpm --filter @pulse/shared build \
  && pnpm --filter @pulse/api prisma:generate \
  && pnpm --filter @pulse/api build

FROM base AS runner
ENV NODE_ENV=production
WORKDIR /app

COPY --from=builder /app/package.json /app/pnpm-workspace.yaml ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared ./packages/shared
COPY --from=builder /app/apps/api ./apps/api

WORKDIR /app/apps/api
EXPOSE 4000

CMD ["sh", "-c", "pnpm prisma:migrate && if [ \"$RUN_SEED_ON_BOOT\" = \"true\" ]; then pnpm prisma:seed; fi && node -r ./register-paths.cjs dist/main.js"]
