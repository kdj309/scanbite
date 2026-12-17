import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { RedisCacheService } from "../common/redis-cache.service";
import type { OffExtraction } from "./off-extraction";
import { fetchOffProduct } from "./off-fetch";
import type { CachedLookup, OffLookupResult } from "./off-lookup.types";
import { mapOffProduct } from "./off-mapper";

const OFF_FIELDS = [
  "product_name",
  "brands",
  "categories",
  "categories_tags",
  "pnns_groups_2",
  "ingredients_text",
  "ingredients",
  "nutriments",
  "nova_group",
  "additives_n",
  "quantity",
  "product_quantity_unit",
  "serving_size",
  "image_front_url",
  "allergens_tags",
  "traces_tags",
  "labels_tags",
].join(",");

/** Redis key prefix for cached lookups ("off:product:<barcode>"). */
export const OFF_LOOKUP_CACHE_PREFIX = "off:product";
const FOUND_TTL_SECONDS = 24 * 60 * 60;
const NOT_FOUND_TTL_SECONDS = 6 * 60 * 60;

/**
 * Most calls we make to Open Food Facts per minute, across the API. OFF
 * limits product reads to 100/min per IP; staying under that keeps a
 * script walking random barcodes from getting our server's IP blocked,
 * which would break first scans for everyone.
 */
export const OFF_CALLS_PER_MINUTE = 60;
const OFF_BUDGET_PREFIX = "off:budget";

@Injectable()
export class OffLookupService {
  private readonly logger = new Logger(OffLookupService.name);
  /** Lookups in progress, so concurrent scans of one barcode share a call. */
  private readonly inFlight = new Map<string, Promise<OffExtraction | null>>();

  constructor(private readonly cache: RedisCacheService) {}

  async lookup(barcode: string): Promise<OffExtraction | null> {
    const cacheKey = `${OFF_LOOKUP_CACHE_PREFIX}:${barcode}`;
    const cached = await this.cache.getJson<CachedLookup>(cacheKey);
    if (cached) {
      return cached.found ? cached.extraction : null;
    }

    const pending = this.inFlight.get(barcode);
    if (pending) return pending;
    const lookup = this.fetchAndCache(barcode, cacheKey).finally(() =>
      this.inFlight.delete(barcode)
    );
    this.inFlight.set(barcode, lookup);
    return lookup;
  }

  private async fetchAndCache(
    barcode: string,
    cacheKey: string
  ): Promise<OffExtraction | null> {
    if (!(await this.withinBudget())) {
      this.logger.warn(`OFF budget used up; not looking up ${barcode} now`);
      throw new ServiceUnavailableException(
        "Busy looking up products. Try again in a minute."
      );
    }
    const result = await this.fetchFromOff(barcode);
    if (result.kind === "error") {
      // Don't poison the cache on a transient failure — let the next
      // lookup try OFF again instead of treating this as a known miss.
      return null;
    }

    const toCache: CachedLookup =
      result.kind === "found"
        ? { found: true, extraction: result.extraction }
        : { found: false };
    await this.cache.setJson(
      cacheKey,
      toCache,
      result.kind === "found" ? FOUND_TTL_SECONDS : NOT_FOUND_TTL_SECONDS
    );
    return result.kind === "found" ? result.extraction : null;
  }

  /**
   * Counts this call against the per-minute budget, shared by every API
   * process through Redis. If Redis can't be reached the call goes ahead.
   */
  private async withinBudget(): Promise<boolean> {
    const minute = Math.floor(Date.now() / 60_000);
    const key = `${OFF_BUDGET_PREFIX}:${minute}`;
    try {
      const calls = await this.cache.client.incr(key);
      if (calls === 1) await this.cache.client.expire(key, 120);
      return calls <= OFF_CALLS_PER_MINUTE;
    } catch {
      return true;
    }
  }

  /** OFF's product mapped to an extraction; null when OFF can't give one. */
  protected async fetchFromOff(barcode: string): Promise<OffLookupResult> {
    const result = await fetchOffProduct(barcode, OFF_FIELDS);
    if (result.kind === "failed") {
      this.logger.warn(`OFF lookup for ${barcode} failed: ${result.reason}`);
      return { kind: "error" };
    }
    const extraction =
      result.kind === "found" ? mapOffProduct(result.product) : null;
    return extraction ? { kind: "found", extraction } : { kind: "not_found" };
  }
}
