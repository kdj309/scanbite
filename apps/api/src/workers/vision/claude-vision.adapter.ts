import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ObjectStorageService } from "../../common/object-storage.service";
import type { Env } from "../../config/env";
import type { ExtractionOutput } from "./extraction-output";
import { callVisionApi } from "./vision-api-client";
import type { ExtractionRequest, VisionPort } from "./vision.port";
import type { AnthropicResponse } from "./claude-vision.types";

const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";
// Sonnet 5.5 always thinks first; room for that plus the JSON answer, so a
// long label isn't cut off mid-reply.
const MAX_TOKENS = 16000;
// If the model ever declines a request, the API retries it on another model
// in the same call instead of failing the label.
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

// Pinned to the exact model the eval validated (docs/research/vision-eval,
// results/2026-11-26-production-prompt.md) — bumping this needs a re-run of
// the eval, not just a version swap.
const CLAUDE_MODEL = "claude-sonnet-5-5";

/**
 * Escalation tier of the vision pipeline (HLD §9 decision, 2026-09-30 eval):
 * only called when Gemini fails or reports low confidence — see
 * TieredVisionAdapter.
 */
@Injectable()
export class ClaudeVisionAdapter implements VisionPort {
  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly storage: ObjectStorageService
  ) {}

  async extract(input: ExtractionRequest): Promise<ExtractionOutput> {
    const apiKey = this.config.get("ANTHROPIC_API_KEY", { infer: true });
    if (!apiKey) {
      throw new Error("ANTHROPIC_API_KEY is not configured");
    }

    return callVisionApi(this.storage, input.photoKeys, {
      url: ANTHROPIC_URL,
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": ANTHROPIC_VERSION,
        "anthropic-beta": FALLBACK_BETA,
      },
      providerLabel: `Claude (${CLAUDE_MODEL})`,
      buildBody: (prompt, photos) => ({
        model: CLAUDE_MODEL,
        max_tokens: MAX_TOKENS,
        fallbacks: "default",
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              ...photos.map((photo) => ({
                type: "image",
                source: {
                  type: "base64",
                  media_type: photo.mediaType,
                  data: photo.base64,
                },
              })),
            ],
          },
        ],
      }),
      extractText: (json) =>
        (json as AnthropicResponse).content?.find(
          (block) => block.type === "text"
        )?.text ?? "",
    });
  }
}
