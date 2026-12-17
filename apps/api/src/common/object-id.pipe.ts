import { objectIdSchema } from "@foodscanner/shared";
import { ZodValidationPipe } from "./zod-validation.pipe";

/**
 * For `@Param("id", ObjectIdParam)`: a malformed id is a 400 with the same
 * body as any other validation error, instead of a Mongoose CastError (500).
 */
export const ObjectIdParam = new ZodValidationPipe(objectIdSchema);
