# 0008. A Redis outage must not take requests down

- Status: accepted
- Date: 2026-12-17

## Context

Redis holds the cache, the rate-limit counters, the OFF budget and the job
queues. By default, ioredis queues and retries commands while it reconnects.
So when Redis was down, every request waited seconds for the rate limiter,
and every verdict failed when the cache read finally gave up.

## Decision

`RedisCacheService` has two connections:

- **`failFastClient`**: no offline queue, no retries, a 500 ms timeout. It
  serves cache reads and writes, rate limits, the OFF budget and the `/health`
  ping. On error the caller carries on without Redis: a cache miss, no rate
  limit, no budget check, "redis: down".
- **`client`**: default behaviour, which waits out a blip. It serves work
  that must happen: single-use sign-in nonces and cache invalidation.

BullMQ uses its own connection.

## Consequences

- With Redis down, the API keeps answering from Mongo. Rate limits are off
  until it returns, so a long outage needs attention: `/health` reports it.
- Each Redis caller has to choose a connection deliberately: "can we carry on
  without this?"
