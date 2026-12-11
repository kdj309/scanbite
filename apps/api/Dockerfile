# API + worker image (same image; the worker runs `node dist/worker`).
# Build from the repo root: docker build -f apps/api/Dockerfile .
FROM node:22-slim AS build
ENV HUSKY=0
WORKDIR /repo
RUN corepack enable

# Dependencies first, so code changes don't reinstall them.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --ignore-scripts --filter api...

COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @foodscanner/shared build && pnpm --filter api build

# Production dependencies only, with the shared package copied in.
RUN pnpm --filter api deploy --prod --legacy --ignore-scripts /out \
  && rm -rf /out/dist && cp -r apps/api/dist /out/dist

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out ./
USER node
EXPOSE 3000
CMD ["node", "dist/main"]
