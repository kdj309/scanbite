import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument, SchemaTypes, Types } from "mongoose";

export const REFRESH_REVOKED_REASONS = [
  "rotated",
  "superseded",
  "logout",
  "reuse_detected",
  "signed_out",
] as const;
export type RefreshRevokedReason = (typeof REFRESH_REVOKED_REASONS)[number];

/**
 * One row per issued refresh token. Only a SHA-256 hash of the token is
 * stored, so a database leak can't be replayed as live sessions.
 *
 * Tokens are single-use: /auth/refresh revokes the presented one and links
 * it to its successor (replaced_by). A rotated token presented again is a
 * retry (the phone never got the response) as long as nothing after it in
 * that chain has been presented; once a later token has been used, the old
 * one must have been copied, and every session for that user is revoked.
 */
@Schema({
  collection: "refresh_tokens",
  timestamps: { createdAt: "created_at", updatedAt: false },
})
export class RefreshToken {
  @Prop({ type: SchemaTypes.ObjectId, ref: "User", required: true })
  user_id!: Types.ObjectId;

  @Prop({ required: true })
  token_hash!: string;

  @Prop({ required: true })
  expires_at!: Date;

  @Prop({ type: Date, default: null })
  revoked_at!: Date | null;

  /**
   * Why it was revoked. "rotated": presented and exchanged for replaced_by.
   * "superseded": never presented; a retry of an earlier token replaced it.
   * Re-presenting either follows replaced_by (see SessionService.refresh);
   * any other reason just fails.
   */
  @Prop({
    type: String,
    enum: [...REFRESH_REVOKED_REASONS, null],
    default: null,
  })
  revoked_reason!: RefreshRevokedReason | null;

  /**
   * The token issued in this one's place. Null on live tokens, and on rows
   * rotated before this field existed (those keep the old 60 s grace rule).
   */
  @Prop({ type: SchemaTypes.ObjectId, default: null })
  replaced_by!: Types.ObjectId | null;

  created_at!: Date;
}

export type RefreshTokenDocument = HydratedDocument<RefreshToken>;
export const RefreshTokenSchema = SchemaFactory.createForClass(RefreshToken);

RefreshTokenSchema.index({ token_hash: 1 }, { unique: true });
RefreshTokenSchema.index({ user_id: 1, revoked_at: 1 });
// Mongo removes rows once they expire; revoked rows stay until then so a
// replayed token is still recognised as reuse rather than as unknown.
RefreshTokenSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });
