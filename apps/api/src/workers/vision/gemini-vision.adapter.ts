import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ObjectStorageService } from "../../common/object-storage.service";
import type { Env } from "../../config/env";
import type { ExtractionOutput } from "./extraction-output";
import { callVisionApi } from "./vision-api-client";
import type { ExtractionRequest, VisionPort } from "./vision.port";
import type { OpenRouterResponse } from "./gemini-vision.types";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MAX_TOKENS = 1500;

/**
 * Primary tier of the vision pipeline (HLD §9 decision, 2026-09-30 eval):
 * Gemini Flash via OpenRouter, matching exactly how the eval validated it
 * (docs/research/vision-eval/run-eval.mjs `callGeminiFlash`) — Gemini has
 * no direct-API path tested, so this is the only production route we have
 * real accuracy/calibration numbers for.
 */
@Injectable()
export class GeminiVisionAdapter implements VisionPort {
  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly storage: ObjectStorageService
  ) {}

  async extract(input: ExtractionRequest): Promise<ExtractionOutput> {
    const apiKey = this.config.get("OPENROUTER_API_KEY", { infer: true });
    if (!apiKey) {
      throw new Error("OPENROUTER_API_KEY is not configured");
    }
    const model = this.config.get("GEMINI_OPENROUTER_MODEL", { infer: true });

    return callVisionApi(this.storage, input.photoKeys, {
      url: OPENROUTER_URL,
      headers: {
        authorization: `Bearer ${apiKey}`,
        "HTTP-Referer": "https://github.com/kdj309/scanbite",
        "X-Title": "ScanBasket vision extraction",
      },
      providerLabel: `Gemini (OpenRouter, model=${model})`,
      buildBody: (prompt, photos) => ({
        model,
        max_tokens: MAX_TOKENS,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              ...photos.map((photo) => ({
                type: "image_url",
                image_url: {
                  url: `data:${photo.mediaType};base64,${photo.base64}`,
                },
              })),
            ],
          },
        ],
      }),
      extractText: (json) => replyText(json as OpenRouterResponse),
    });
  }
}

/**
 * The reply, or why it stopped short. Gemini halts mid-reply when copying a
 * label word for word trips its recitation filter ("RECITATION", seen on
 * ingredient lists in the 2026-11-29 import); the half reply would only
 * fail as bad JSON, hiding the reason. Either way Claude reads it instead.
 */
function replyText(response: OpenRouterResponse): string {
  const choice = response.choices?.[0];
  const finish = choice?.finish_reason;
  if (finish && finish !== "stop") {
    throw new Error(
      `Gemini stopped early: ${choice.native_finish_reason ?? finish}`
    );
  }
  return choice?.message?.content ?? "";
}
