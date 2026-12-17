# ScanBasket

Scan a packaged food's barcode, or photograph its label, and see whether it
suits each person in your household: Safe, Caution or Avoid, with the reasons.
Verdicts follow WHO SEARO, ICMR and FSSAI limits and take each member's age,
health conditions (diabetes, high blood pressure) and allergies into account.
Built for India.

## What's here

| Path              | What it is                                                                                  |
| ----------------- | ------------------------------------------------------------------------------------------- |
| `apps/api`        | NestJS API and background worker (MongoDB, Redis, BullMQ, S3). [README](apps/api/README.md) |
| `apps/mobile`     | Expo / React Native app. [README](apps/mobile/README.md)                                    |
| `packages/shared` | Zod schemas and types shared by the API and the app                                         |
| `deploy`          | Production setup: Docker Compose for the droplet. [README](deploy/README.md)                |
| `site`            | The static website (privacy policy, delete-account page)                                    |
| `docs/adr`        | Architecture decisions and why they were made                                               |
| `docs/agents`     | Notes for coding agents (issue tracker, labels, domain docs)                                |

## Quick start

Needs Node 22+, pnpm and Docker.

```bash
pnpm install
cp .env.example .env                  # MinIO login for docker-compose
cp apps/api/.env.example apps/api/.env
pnpm compose:up                       # Mongo (host port 27018), Redis, MinIO
pnpm --filter api dev                 # API on :3000
pnpm --filter api worker              # background jobs, in a second terminal
pnpm dev:mobile                       # the app, in a third
```

Fill in `apps/api/.env` first; [apps/api/README.md](apps/api/README.md#setup)
lists the values for local development.

## Checks

CI (`.github/workflows/ci.yml`) runs these. Run them before pushing:

```bash
pnpm lint
pnpm typecheck
pnpm format:check
pnpm build
pnpm --filter api test                          # unit tests
pnpm --filter api test:integration              # needs Mongo and Redis
pnpm --filter @foodscanner/mobile test --ci
```

Integration tests use `MONGODB_TEST_URI` (default
`mongodb://127.0.0.1:27018/foodscanner_test`) and `REDIS_URL` (default
`redis://127.0.0.1:6379`), and drop their own databases when done.
