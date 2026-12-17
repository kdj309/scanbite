import { Injectable, Logger, type OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Redis from "ioredis";
import type { Env } from "../config/env";

/** At most one "cache unavailable" warning per this long. */
const WARN_EVERY_MS = 60_000;

/**
 * Generic Redis-backed cache primitives, shared by the whole app. Domain-specific caches (verdicts today, anything else later)
 * should depend on this rather than each opening their own Redis client
 * and re-implementing get/set/pattern-delete.
 */
@Injectable()
export class RedisCacheService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisCacheService.name);
  private lastWarnAt = 0;
  /**
   * Waits out a Redis blip (queues and retries commands). For work that
   * must happen: sign-in claims, cache invalidation.
   */
  readonly client: Redis;
  /**
   * For work that must not hold a request up when Redis is down (cache
   * reads and writes, rate limits, the Open Food Facts budget, /health):
   * commands fail at once instead of queueing until Redis comes back, and
   * the caller carries on without Redis.
   */
  readonly failFastClient: Redis;

  constructor(config: ConfigService<Env, true>) {
    const url = config.get("REDIS_URL", { infer: true });
    this.client = new Redis(url);
    this.failFastClient = new Redis(url, {
      enableOfflineQueue: false,
      maxRetriesPerRequest: 0,
      commandTimeout: 500,
    });
    // Errors surface on each command; don't let reconnect noise crash.
    this.failFastClient.on("error", () => undefined);
  }

  /** The cached value; a miss if there is none or Redis can't be reached. */
  async getJson<T>(key: string): Promise<T | undefined> {
    let raw: string | null;
    try {
      raw = await this.failFastClient.get(key);
    } catch (error) {
      this.warnUnavailable(error);
      return undefined;
    }
    // Outside the try: bad data in the cache is a bug, not an outage.
    return raw ? (JSON.parse(raw) as T) : undefined;
  }

  /** Caches the value; skipped if Redis can't be reached. */
  async setJson<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    try {
      await this.failFastClient.set(
        key,
        JSON.stringify(value),
        "EX",
        ttlSeconds
      );
    } catch (error) {
      this.warnUnavailable(error);
    }
  }

  private warnUnavailable(error: unknown): void {
    const now = Date.now();
    if (now - this.lastWarnAt < WARN_EVERY_MS) return;
    this.lastWarnAt = now;
    const reason = error instanceof Error ? error.message : String(error);
    this.logger.warn(`Cache unavailable, carrying on without it: ${reason}`);
  }

  /**
   * Deletes every key matching a glob-style SCAN pattern (e.g. "foo:*").
   * Uses SCAN, not KEYS, so it doesn't block Redis while walking the
   * keyspace.
   */
  async deleteByPattern(pattern: string): Promise<void> {
    const stream = this.client.scanStream({ match: pattern, count: 100 });
    const keys: string[] = [];
    for await (const chunk of stream) {
      keys.push(...(chunk as string[]));
    }
    if (keys.length > 0) {
      await this.client.del(...keys);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.quit();
    this.failFastClient.disconnect();
  }
}
