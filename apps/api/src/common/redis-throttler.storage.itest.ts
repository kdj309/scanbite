/**
 * Rate-limit counters in real Redis.
 *
 *   pnpm --filter api build && pnpm --filter api test:integration
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, describe, it } from "node:test";
import Redis from "ioredis";
import { TEST_REDIS_URL } from "./integration-db";
import { RedisThrottlerStorage } from "./redis-throttler.storage";

describe("RedisThrottlerStorage (integration)", () => {
  const redis = new Redis(TEST_REDIS_URL);
  const storage = new RedisThrottlerStorage(redis);
  after(() => redis.quit());

  it("counts hits and blocks past the limit until the block expires", async () => {
    const key = randomUUID();
    const hit = () => storage.increment(key, 60_000, 2, 60_000, "default");
    assert.equal((await hit()).isBlocked, false);
    assert.equal((await hit()).totalHits, 2);
    const third = await hit();
    assert.equal(third.isBlocked, true);
    assert.ok(third.timeToBlockExpire > 0);
    assert.equal((await hit()).isBlocked, true);
  });

  it("keeps counts across instances (e.g. after a restart)", async () => {
    const key = randomUUID();
    await storage.increment(key, 60_000, 5, 60_000, "default");
    const again = new RedisThrottlerStorage(redis);
    assert.equal(
      (await again.increment(key, 60_000, 5, 60_000, "default")).totalHits,
      2
    );
  });

  it("lets requests through at once if Redis is unreachable", async () => {
    // Same options as RedisCacheService.failFastClient.
    const down = new Redis("redis://127.0.0.1:1", {
      enableOfflineQueue: false,
      maxRetriesPerRequest: 0,
      commandTimeout: 500,
    });
    down.on("error", () => undefined);
    const started = Date.now();
    const result = await new RedisThrottlerStorage(down).increment(
      "k",
      60_000,
      1,
      60_000,
      "default"
    );
    assert.equal(result.isBlocked, false);
    assert.ok(Date.now() - started < 1000, "must not wait for Redis");
    down.disconnect();
  });
});
