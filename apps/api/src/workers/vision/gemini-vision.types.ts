/** The parts of OpenRouter's chat completion response the adapter reads. */
export type OpenRouterChoice = {
  message?: { content?: string };
  /** "stop" when the reply is whole; "error", "length", ... when cut off. */
  finish_reason?: string | null;
  /** The provider's own reason, e.g. Gemini's "RECITATION". */
  native_finish_reason?: string | null;
};

export type OpenRouterResponse = {
  choices?: OpenRouterChoice[];
};
