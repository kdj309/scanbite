import { z } from "zod";
import { objectIdSchema } from "./primitives";

export const unresolvedTermSchema = z.object({
  id: objectIdSchema,
  raw_string: z.string().min(1),
  occurrence_count: z.number().int().nonnegative(),
  first_seen: z.string(),
  last_seen: z.string(),
  status: z.enum(["pending", "resolved"]),
});
export type UnresolvedTerm = z.infer<typeof unresolvedTermSchema>;

export const listUnresolvedTermsResponseSchema = z.object({
  items: z.array(unresolvedTermSchema),
});
export type ListUnresolvedTermsResponse = z.infer<
  typeof listUnresolvedTermsResponseSchema
>;

export const newIngredientSchema = z.object({
  canonical_name: z.string().min(1),
  category: z.string().min(1).optional(),
  ins_code: z.string().min(1).optional(),
});
export type NewIngredient = z.infer<typeof newIngredientSchema>;

export const resolveUnresolvedTermRequestSchema = z
  .object({
    canonical_ingredient_id: objectIdSchema.optional(),
    new_ingredient: newIngredientSchema.optional(),
  })
  .refine(
    (body) =>
      Boolean(body.canonical_ingredient_id) !== Boolean(body.new_ingredient),
    {
      message:
        "Provide either canonical_ingredient_id or new_ingredient, not both",
    }
  );
export type ResolveUnresolvedTermRequest = z.infer<
  typeof resolveUnresolvedTermRequestSchema
>;

export const resolveUnresolvedTermResponseSchema = z.object({
  unresolved_term_id: objectIdSchema,
  ingredient_id: objectIdSchema,
});
export type ResolveUnresolvedTermResponse = z.infer<
  typeof resolveUnresolvedTermResponseSchema
>;

/** A photo read the system wasn't sure enough to publish by itself. */
export const reviewItemSchema = z.object({
  product_version_id: objectIdSchema,
  barcode: z.string(),
  name: z.string(),
  brand: z.string(),
  category: z.string(),
  extraction_confidence: z.number().nullable(),
  ingredient_count: z.number().int().nonnegative(),
  /** The version it would replace, if the barcode already has one. */
  live_version_id: objectIdSchema.nullable(),
  submission_ids: z.array(objectIdSchema),
  photo_keys: z.array(z.string()),
  submitted_at: z.string(),
});
export type ReviewItem = z.infer<typeof reviewItemSchema>;

export const listReviewQueueResponseSchema = z.object({
  items: z.array(reviewItemSchema),
});
export type ListReviewQueueResponse = z.infer<
  typeof listReviewQueueResponseSchema
>;

export const reviewDecisionResponseSchema = z.object({
  product_version_id: objectIdSchema,
  decision: z.enum(["approved", "rejected"]),
  /** Submissions waiting on this version, now ready or failed. */
  submissions_updated: z.number().int().nonnegative(),
});
export type ReviewDecisionResponse = z.infer<
  typeof reviewDecisionResponseSchema
>;

/** A job that used up its retries, kept for 30 days. */
export const deadLetterSchema = z.object({
  id: z.string(),
  source_queue: z.string(),
  job_name: z.string(),
  failed_reason: z.string(),
  attempts_made: z.number().int().nonnegative(),
  submission_id: objectIdSchema.nullable(),
  dead_at: z.string(),
  /** Only extraction and promote jobs can be run again from here. */
  replayable: z.boolean(),
});
export type DeadLetter = z.infer<typeof deadLetterSchema>;

export const listDeadLettersResponseSchema = z.object({
  items: z.array(deadLetterSchema),
});
export type ListDeadLettersResponse = z.infer<
  typeof listDeadLettersResponseSchema
>;
