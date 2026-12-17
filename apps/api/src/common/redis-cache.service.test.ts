import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { RedisCacheService } from "./redis-cache.service";

describe("RedisCacheService with Redis unreachable", () => {
  // Nothing listens on port 1: every command fails.
  const cache = new RedisCacheService({
    get: () => "redis://127.0.0.1:1",
  } as never);
  after(() => cache.onModuleDestroy().catch(() => undefined));

  it("reads as a miss at once instead of waiting for Redis", async () => {
    const started = Date.now();
    assert.equal(await cache.getJson("any"), undefined);
    assert.ok(Date.now() - started < 1000, "must not wait for Redis");
  });

  it("skips the write instead of failing", async () => {
    await cache.setJson("any", { a: 1 }, 60);
  });
});
