# ScanBasket API

NestJS backend for ScanBasket. It looks products up by barcode, scores them
against food rules and each household member's conditions and allergies, and
reads label photos for products it doesn't know yet.

- **MongoDB** (Mongoose) stores products, versions, users, households, scans
  and rule sets.
- **Redis** holds the cache, rate-limit and Open Food Facts budget counters,
  and the BullMQ job queues.
- **S3-compatible storage** keeps label photos: MinIO locally, a private
  DigitalOcean Space in production.
- **Two processes from one codebase.** `main.ts` serves HTTP. `worker.ts`
  sets `WORKER_MODE=true` and also runs the queue processors.

## Setup

From the repo root:

```bash
pnpm install
cp .env.example .env                      # MinIO login for docker-compose
cp apps/api/.env.example apps/api/.env
pnpm compose:up
```

`apps/api/.env` for local development:

```
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27018/foodscanner
REDIS_URL=redis://127.0.0.1:6379
JWT_SECRET=<any random string, 16+ characters>
TOKEN_ENCRYPTION_KEY=<openssl rand -base64 32>
S3_ENDPOINT=http://127.0.0.1:9000
S3_ACCESS_KEY=<MINIO_ROOT_USER from the root .env>
S3_SECRET_KEY=<MINIO_ROOT_PASSWORD from the root .env>
S3_BUCKET=foodscanner-labels
S3_REGION=us-east-1
S3_FORCE_PATH_STYLE=true
```

Docker's Mongo listens on host port **27018**, so it doesn't clash with a
local `mongod` on 27017. `src/config/env.ts` validates every setting at boot
and fails with a clear message if one is missing or wrong. The settings you
are most likely to change:

| Setting                                    | Default      | What it does                                                                                                                                                           |
| ------------------------------------------ | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VISION_PROVIDER`                          | `stub`       | `stub` returns a canned read. `tiered` reads with Gemini through OpenRouter and escalates to Claude when unsure; it needs `OPENROUTER_API_KEY` and `ANTHROPIC_API_KEY` |
| `PUSH_PROVIDER`                            | `noop`       | `noop` logs pushes. `expo` sends them; that needs FCM / APNs credentials in EAS                                                                                        |
| `GOOGLE_CLIENT_IDS`, `APPLE_CLIENT_IDS`    | empty        | Turn on Google / Apple sign-in. Empty means those routes answer 503                                                                                                    |
| `ADMIN_EMAIL`                              | none         | Signing in with Google as this address gives the admin role                                                                                                            |
| `JWT_EXPIRES_IN`, `REFRESH_TOKEN_TTL_DAYS` | `15m`, `180` | Access and refresh token lifetimes                                                                                                                                     |
| `VERDICT_CACHE_TTL_SECONDS`                | `3600`       | How long a product's general verdict is cached                                                                                                                         |
| `TRUST_PROXY`                              | unset        | Set only behind a reverse proxy (production)                                                                                                                           |

`.env.example` has the rest: Apple keys, the Amazon associate tag, the
Gemini model and the Expo access token.

## Run

```bash
pnpm --filter api dev       # API on http://localhost:3000, restarts on change
pnpm --filter api worker    # the worker: needed for photo reads and pushes
```

Without the worker, photo submissions stay "processing". The worker's
10-minute sweep picks them up once it starts.

When `NODE_ENV=development`, the API seeds what it needs to score on boot:
the rule set, the personalization rules and a fixture product at barcode
`8900000000000`. Real catalogue data comes from the scripts under
[Admin scripts](#admin-scripts).

## How a barcode is resolved

1. **Our database.** If the barcode has a live product version, it is
   scored and returned.
2. **Open Food Facts.** On first sight the barcode is looked up on OFF
   (`src/off`). Found products are stored as a live version with source
   `off`. Lookups are cached, and calls are capped at 60 a minute in total
   and 10 a minute per account.
3. **Label photos.** Otherwise the app asks for photos
   (`POST /v1/products/:barcode/submissions`). The worker reads them
   (`src/workers`) and creates a pending version. That version goes live
   automatically if nothing was live, if it fills a "no result", or if the
   read's confidence is at least 0.9. Otherwise it waits for review.

Verdicts come from rules stored as data (`rule_sets`, `src/scoring`), then a
per-member layer for conditions and allergies (`src/personalization`).

## Background jobs

| Queue          | Job                                                                         |
| -------------- | --------------------------------------------------------------------------- |
| `extraction`   | Read a submission's photos, plan what to do, and create the pending version |
| `promote`      | Decide whether a pending version goes live                                  |
| `notification` | Send "ready / needs review / failed" pushes and check Expo receipts         |
| `dlq`          | Jobs that used up their retries, kept 30 days                               |
| `maintenance`  | Every 10 minutes: re-queue submissions stuck in "processing"                |

Each step saves its progress on the submission (the vision read, the pending
version's id). A retry or re-queue therefore doesn't pay for a second read or
create a second version.

## Routes

Everything except `/health` is under `/v1` and needs
`Authorization: Bearer <access token>`. The exceptions are
`/auth/anonymous`, `/auth/refresh`, `/auth/logout` and Apple's server
notifications. Google and Apple sign-in take the anonymous account's token,
which lets them link to it.

| Area      | Routes                                                                                                                                                                                                                       |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth      | `POST /auth/anonymous`, `/auth/google`, `/auth/apple`, `/auth/refresh`, `/auth/logout`, `/auth/apple/notifications`                                                                                                          |
| Account   | `GET /me`, `DELETE /me`, `PUT /me/language`, `POST` / `DELETE /me/health-consent`                                                                                                                                            |
| Household | `GET` / `POST /household-members`, `PATCH` / `DELETE /household-members/:id`, `GET /household-members/:id/scans`                                                                                                             |
| Products  | `GET /products/:barcode`, `GET /products/:barcode/alternatives`, `GET /products` (catalogue by category), `GET /products/search`, `GET /categories`                                                                          |
| Scans     | `POST /scans`, `GET /scans`, `DELETE /scans/:id`                                                                                                                                                                             |
| Photos    | `POST /products/:barcode/submissions`, `GET /submissions/:id`, `POST /label-checks`, `GET /label-checks/:id`                                                                                                                 |
| Push      | `PUT /devices`, `DELETE /devices/:token`                                                                                                                                                                                     |
| Content   | `GET /rule-explainers`                                                                                                                                                                                                       |
| Admin     | `GET /admin/unresolved-terms`, `POST /admin/unresolved-terms/:id/resolve`, `GET /admin/review-queue`, `POST /admin/review-queue/:id/approve` and `/reject`, `GET /admin/dead-letters`, `POST /admin/dead-letters/:id/replay` |
| Health    | `GET /health` (Mongo, Redis, S3)                                                                                                                                                                                             |

The Postman collection in `postman/` covers these routes. A quick try:

```bash
TOKEN=$(curl -s -X POST localhost:3000/v1/auth/anonymous \
  -H 'Content-Type: application/json' -d '{}' | jq -r .access_token)
curl localhost:3000/v1/products/8900000000000 -H "Authorization: Bearer $TOKEN"
```

An unknown barcode returns `{"found": false}`, not a 404. Malformed ids
return 400. Rate limits return 429. If OFF's budget is used up, the response
is 503.

## Admin scripts

These are one-off data jobs in `src/admin/`, run from `apps/api` after
`pnpm build`. Most of them do a dry run by default and only write with
`--apply`. Each file's header says what it does and how to run it.

| Script                      | What it does                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------------ |
| `seed-rule-explainers`      | Upserts the reviewed "why this rule" content                                               |
| `seed-common-products`      | Seeds ~20 common Indian products, tagged `manual_seed`                                     |
| `import-off-photos`         | Reads label photos of popular OFF India products into pending versions, tagged `off_photo` |
| `backfill-off-fields`       | Fills newer OFF fields (image, quantity, serving, allergens) on old imports                |
| `refresh-off-nutrition`     | Re-reads OFF nutrition with the current mapper                                             |
| `repair-nutrition`          | Fixes drinks stored as solids and physically impossible values                             |
| `recategorise-off-desserts` | Re-files photo imports stored under the dessert shelf's name                               |

Scripts that read settings take them from `.env`, e.g.
`node --env-file=.env dist/admin/import-off-photos.js`.

## Tests

```bash
pnpm --filter api build                # tests run from dist/
pnpm --filter api test                 # unit: *.test.ts, no services needed
pnpm --filter api test:integration     # *.itest.ts: real Mongo and Redis
```

Integration tests use `MONGODB_TEST_URI` (default
`mongodb://127.0.0.1:27018/foodscanner_test`) and `REDIS_URL`. They cover
the parts where the database is the point: one live version per barcode,
token rotation, the extraction pipeline, the stuck-submission sweep and the
admin review.

## Layout

```
src/
  auth/              anonymous + Google/Apple sign-in, refresh-token rotation,
                     account deletion, guards
  household/         household members
  products/          barcode lookup, search, categories
  alternatives/      "better options" for a product
  scans/             scan history; label checks (packs with no barcode)
  submissions/       photo uploads
  off/               Open Food Facts lookup, mapping, budget
  product-versions/  creating versions from reads or imports
  consensus/         pending → live promotion
  scoring/           rules-as-data evaluator, WHO food groups
  personalization/   per-member conditions on top of the base verdict
  allergens/         allergen detection
  alias/             ingredient text → canonical ingredient
  rule-explainers/   "why this rule" content
  devices/, push/    push tokens and sending
  workers/           queue processors, vision adapters, sweep, dev seed
  admin/             admin endpoints and one-off data scripts
  health/            /health
  i18n/              server-side text (en, hi, kn)
  common/            Redis, S3, id/Mongo error handling, rate limits
  database/          Mongoose schemas
  config/            settings validation
```

Decisions behind this shape are in [`docs/adr`](../../docs/adr).
