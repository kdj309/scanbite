import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { ServiceUnavailableException } from "@nestjs/common";
import { RedisCacheService } from "../common/redis-cache.service";
import type { OffExtraction } from "./off-extraction";
import {
  OFF_CALLS_PER_MINUTE,
  OFF_CALLS_PER_USER_PER_MINUTE,
  OffLookupService,
} from "./off-lookup.service";
import type { OffLookupResult } from "./off-lookup.types";

function fakeCache(): RedisCacheService & { store: Map<string, unknown> } {
  const store = new Map<string, unknown>();
  return {
    store,
    getJson: async (key: string) => store.get(key),
    setJson: async (key: string, value: unknown) => {
      store.set(key, value);
    },
  } as unknown as RedisCacheService & { store: Map<string, unknown> };
}

function jsonResponse(body: unknown, ok = true, status = 200) {
  return {
    ok,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

describe("OffLookupService", () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("returns and caches a found product", async () => {
    global.fetch = (async () =>
      jsonResponse({
        status: 1,
        product: {
          product_name: "Parle-G",
          ingredients_text: "Sugar, Wheat Flour",
        },
      })) as unknown as typeof fetch;

    const cache = fakeCache();
    const service = new OffLookupService(cache);
    const result = await service.lookup("123");

    assert.equal(result?.name, "Parle-G");
    assert.equal(
      (cache.store.get("off:product:123") as { found: boolean }).found,
      true
    );
  });

  it("caches a genuine not-found (status: 0) as negative", async () => {
    global.fetch = (async () =>
      jsonResponse({ status: 0 })) as unknown as typeof fetch;

    const cache = fakeCache();
    const service = new OffLookupService(cache);
    const result = await service.lookup("456");

    assert.equal(result, null);
    assert.deepEqual(cache.store.get("off:product:456"), { found: false });
  });

  it("does NOT cache a transient HTTP failure", async () => {
    global.fetch = (async () =>
      jsonResponse({}, false, 503)) as unknown as typeof fetch;

    const cache = fakeCache();
    const service = new OffLookupService(cache);
    const result = await service.lookup("789");

    assert.equal(result, null);
    assert.equal(cache.store.has("off:product:789"), false);
  });

  it("does NOT cache a network-level failure", async () => {
    global.fetch = (async () => {
      throw new Error("network down");
    }) as unknown as typeof fetch;

    const cache = fakeCache();
    const service = new OffLookupService(cache);
    const result = await service.lookup("999");

    assert.equal(result, null);
    assert.equal(cache.store.has("off:product:999"), false);
  });

  it("returns a cached result without calling fetch again", async () => {
    let fetchCalls = 0;
    global.fetch = (async () => {
      fetchCalls++;
      return jsonResponse({ status: 0 });
    }) as unknown as typeof fetch;

    const cache = fakeCache();
    cache.store.set("off:product:111", { found: false });
    const service = new OffLookupService(cache);
    const result = await service.lookup("111");

    assert.equal(result, null);
    assert.equal(fetchCalls, 0);
  });
});

/** An empty cache plus the counter the per-minute budget uses. */
function countingCache(): RedisCacheService {
  const counters = new Map<string, number>();
  return {
    getJson: async () => null,
    setJson: async () => undefined,
    failFastClient: {
      incr: async (key: string) => {
        counters.set(key, (counters.get(key) ?? 0) + 1);
        return counters.get(key)!;
      },
      expire: async () => 1,
    },
  } as unknown as RedisCacheService;
}

/** Counts calls to OFF instead of making them. */
class CountingLookup extends OffLookupService {
  calls = 0;
  protected async fetchFromOff(): Promise<OffLookupResult> {
    this.calls++;
    await new Promise((resolve) => setTimeout(resolve, 5));
    return { kind: "found", extraction: { name: "x" } as OffExtraction };
  }
}

describe("OffLookupService limits", () => {
  it("makes one call to OFF for concurrent lookups of one barcode", async () => {
    const off = new CountingLookup(countingCache());
    const results = await Promise.all([
      off.lookup("8901234567890"),
      off.lookup("8901234567890"),
      off.lookup("8901234567890"),
    ]);
    assert.equal(off.calls, 1);
    assert.ok(results.every((r) => r?.name === "x"));
  });

  // A fixed clock, so the loop can't cross into the next minute's budget.
  function atFixedMinute<T>(run: () => Promise<T>): Promise<T> {
    const realNow = Date.now;
    Date.now = () => 1_800_000_000_000;
    return run().finally(() => {
      Date.now = realNow;
    });
  }

  it("refuses with 503 once the per-minute budget is used up", () =>
    atFixedMinute(async () => {
      const off = new CountingLookup(countingCache());
      for (let i = 0; i < OFF_CALLS_PER_MINUTE; i++) {
        await off.lookup(`89000000${String(i).padStart(5, "0")}`);
      }
      await assert.rejects(
        off.lookup("8909999999999"),
        ServiceUnavailableException
      );
      assert.equal(off.calls, OFF_CALLS_PER_MINUTE);
    }));

  it("caps one account's share so others can still look products up", () =>
    atFixedMinute(async () => {
      const off = new CountingLookup(countingCache());
      for (let i = 0; i < OFF_CALLS_PER_USER_PER_MINUTE; i++) {
        await off.lookup(`89100000${String(i).padStart(5, "0")}`, "script");
      }
      await assert.rejects(
        off.lookup("8919999999999", "script"),
        ServiceUnavailableException
      );
      assert.equal((await off.lookup("8929999999999", "someone"))?.name, "x");
    }));

  it("doesn't refuse someone who joins a lookup refused for its caller", () =>
    atFixedMinute(async () => {
      const off = new CountingLookup(countingCache());
      for (let i = 0; i < OFF_CALLS_PER_USER_PER_MINUTE; i++) {
        await off.lookup(`89300000${String(i).padStart(5, "0")}`, "script");
      }
      const [script, someone] = await Promise.allSettled([
        off.lookup("8939999999999", "script"),
        off.lookup("8939999999999", "someone"),
      ]);
      assert.equal(script.status, "rejected");
      assert.equal(someone.status, "fulfilled");
    }));
});
