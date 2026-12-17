# 0002. One codebase, two processes: API and BullMQ worker

- Status: accepted
- Date: 2026-09-28

## Context

Reading label photos takes seconds and calls paid, sometimes failing,
external models. Pushes need retries. None of that should run inside an HTTP
request.

## Decision

The API and the worker are the same NestJS app. `worker.ts` sets
`WORKER_MODE=true`, which also registers the queue processors (extraction,
promote, notification, DLQ, maintenance). Jobs go through BullMQ on Redis,
with retries and backoff. A job that uses up its retries is copied to a
dead-letter queue, which is kept for 30 days.

## Consequences

- One build and one image. The modules, schemas and rules are shared, so the
  API and the worker can't disagree about the data model.
- They scale separately: in production they are two containers from one
  image.
- The worker must be running for photo submissions to finish. Locally that
  means a second process (`pnpm --filter api worker`).
