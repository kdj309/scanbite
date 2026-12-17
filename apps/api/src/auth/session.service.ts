import { Injectable, Logger, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { InjectModel } from "@nestjs/mongoose";
import type { AuthTokenResponse } from "@foodscanner/shared";
import { Model, Types } from "mongoose";
import { createHash, randomBytes } from "node:crypto";
import type { Env } from "../config/env";
import {
  RefreshToken,
  RefreshTokenDocument,
  type RefreshRevokedReason,
} from "../database/schemas/refresh-token.schema";
import { User, UserDocument } from "../database/schemas/user.schema";
import type { JwtPayload, TokenTimes } from "./auth.types";
import { serializeUser } from "./serialize-user";

// Rows rotated before replaced_by existed can't tell a retry from theft by
// following the chain; for those, a re-presented token within this window
// is still treated as a retry. They age out with the refresh token TTL.
const LEGACY_REUSE_GRACE_MS = 60 * 1000;

// Each lost response adds one superseded link to the chain; this is far
// more than a phone on a bad network makes before a response gets through.
const MAX_CHAIN_HOPS = 100;

// Concurrent calls changing the end of the same chain: look again this
// many times before giving up.
const MAX_RACE_ATTEMPTS = 5;

export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Access + refresh tokens: issuing, rotating, revoking. */
@Injectable()
export class SessionService {
  private readonly logger = new Logger(SessionService.name);

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
    @InjectModel(RefreshToken.name)
    private readonly refreshTokens: Model<RefreshTokenDocument>,
    @InjectModel(User.name) private readonly users: Model<UserDocument>
  ) {}

  /**
   * A new access token plus a refresh token: a fresh one, or one the caller
   * already saved (refresh rotation saves it before linking to it).
   */
  async issue(
    user: UserDocument,
    accountSwitched = false,
    refreshToken?: string
  ): Promise<AuthTokenResponse> {
    const payload: JwtPayload = { sub: user.id as string, role: user.role };
    const access_token = await this.jwt.signAsync(payload);
    const { exp, iat } = this.jwt.decode<TokenTimes>(access_token);
    return {
      access_token,
      token_type: "Bearer",
      expires_in: exp - iat,
      refresh_token:
        refreshToken ?? (await this.createRefreshToken(user._id)).token,
      user: serializeUser(user),
      account_switched: accountSwitched,
    };
  }

  /**
   * Exchanges a refresh token for a new pair. The successor is saved first
   * and the presented token is then retired and linked to it in one
   * conditional update, so every link points at a row that exists and two
   * concurrent calls can't both rotate it. A token that was already
   * rotated goes to retry().
   */
  async refresh(token: string): Promise<AuthTokenResponse> {
    const now = new Date();
    let presented = await this.refreshTokens
      .findOne({ token_hash: hashRefreshToken(token) })
      .exec();
    if (!presented || presented.expires_at <= now) {
      throw new UnauthorizedException("Invalid refresh token");
    }
    if (presented.revoked_at === null) {
      const successor = await this.createRefreshToken(presented.user_id);
      const rotated = await this.refreshTokens
        .findOneAndUpdate(
          { _id: presented._id, revoked_at: null },
          {
            $set: {
              revoked_at: now,
              revoked_reason: "rotated",
              replaced_by: successor.id,
            },
          },
          { new: true }
        )
        .exec();
      if (rotated) {
        return this.issueFor(presented.user_id, successor.token);
      }
      // A concurrent call rotated it first: handle this one as its retry.
      await this.discard(successor.id);
      presented = await this.refreshTokens.findById(presented._id).exec();
      if (!presented) {
        throw new UnauthorizedException("Invalid refresh token");
      }
    }
    return this.retry(presented, now);
  }

  /**
   * Revokes one session. Unknown or already-ended tokens are not an error.
   * A token a retry already replaced ends the live token at the end of its
   * chain, so logging out from a phone holding it still signs that phone out.
   */
  async logout(token: string): Promise<void> {
    const presented = await this.refreshTokens
      .findOne({ token_hash: hashRefreshToken(token) })
      .exec();
    if (!presented) return;
    let target: RefreshTokenDocument | null = null;
    if (presented.revoked_at === null) {
      target = presented;
    } else if (isReplaced(presented.revoked_reason)) {
      const end = await this.chainEnd(presented);
      if (end.kind === "live") target = end.tail;
    }
    if (target) {
      await this.refreshTokens
        .updateOne(
          { _id: target._id, revoked_at: null },
          { $set: { revoked_at: new Date(), revoked_reason: "logout" } }
        )
        .exec();
    }
  }

  async revokeAll(
    userId: Types.ObjectId,
    reason: RefreshRevokedReason = "signed_out"
  ): Promise<void> {
    await this.refreshTokens
      .updateMany(
        { user_id: userId, revoked_at: null },
        { $set: { revoked_at: new Date(), revoked_reason: reason } }
      )
      .exec();
  }

  /** Account deletion: remove every session row for the user. */
  async deleteAll(userId: Types.ObjectId): Promise<void> {
    await this.refreshTokens.deleteMany({ user_id: userId }).exec();
  }

  /**
   * A token that couldn't be rotated because it already was. If no token
   * after it has been presented, the phone never received the earlier
   * response (lost on a weak connection, app killed): however long ago that
   * was, it gets a new pair, and the unused live token is retired. If a
   * later token has been presented, someone else holds a copy, so every
   * session for the user is revoked. Logged-out and signed-out tokens fail.
   */
  private async retry(
    presented: RefreshTokenDocument,
    now: Date
  ): Promise<AuthTokenResponse> {
    if (!isReplaced(presented.revoked_reason)) {
      throw new UnauthorizedException("Invalid refresh token");
    }
    if (presented.replaced_by === null) {
      return this.legacyRetry(presented, now);
    }
    for (let attempt = 0; attempt < MAX_RACE_ATTEMPTS; attempt++) {
      const end = await this.chainEnd(presented);
      if (end.kind === "used") {
        return this.reuseDetected(presented.user_id);
      }
      if (end.kind === "ended") {
        throw new UnauthorizedException("Invalid refresh token");
      }
      const replacement = await this.createRefreshToken(presented.user_id);
      const superseded = await this.refreshTokens
        .updateOne(
          { _id: end.tail._id, revoked_at: null },
          {
            $set: {
              revoked_at: now,
              revoked_reason: "superseded",
              replaced_by: replacement.id,
            },
          }
        )
        .exec();
      if (superseded.matchedCount === 1) {
        return this.issueFor(presented.user_id, replacement.token);
      }
      // A concurrent call changed the tail first; look again.
      await this.discard(replacement.id);
    }
    throw new UnauthorizedException("Invalid refresh token");
  }

  /**
   * Follows replaced_by through tokens that retries superseded (never
   * presented) to the end of the chain: a live token nobody has used yet,
   * a token someone presented ("used"), or a session that has ended.
   */
  private async chainEnd(start: RefreshTokenDocument): Promise<ChainEnd> {
    let id = start.replaced_by;
    for (let hop = 0; hop < MAX_CHAIN_HOPS && id !== null; hop++) {
      const next = await this.refreshTokens.findById(id).exec();
      if (!next) break; // deleted with the account, or expired
      if (next.revoked_at === null) return { kind: "live", tail: next };
      if (next.revoked_reason === "rotated") return { kind: "used" };
      if (next.revoked_reason !== "superseded") break;
      id = next.replaced_by;
    }
    return { kind: "ended" };
  }

  /** Rows rotated before replaced_by existed: the old time-window rule. */
  private async legacyRetry(
    presented: RefreshTokenDocument,
    now: Date
  ): Promise<AuthTokenResponse> {
    const isRecent =
      presented.revoked_at !== null &&
      now.getTime() - presented.revoked_at.getTime() <= LEGACY_REUSE_GRACE_MS;
    if (!isRecent) {
      return this.reuseDetected(presented.user_id);
    }
    const fresh = await this.createRefreshToken(presented.user_id);
    return this.issueFor(presented.user_id, fresh.token);
  }

  private async reuseDetected(userId: Types.ObjectId): Promise<never> {
    this.logger.warn(
      `refresh token reuse for user=${String(userId)}; revoking all sessions`
    );
    await this.revokeAll(userId, "reuse_detected");
    throw new UnauthorizedException("Invalid refresh token");
  }

  private async issueFor(
    userId: Types.ObjectId,
    refreshToken: string
  ): Promise<AuthTokenResponse> {
    const user = await this.users.findById(userId).exec();
    if (!user) {
      throw new UnauthorizedException("Invalid refresh token");
    }
    return this.issue(user, false, refreshToken);
  }

  private async createRefreshToken(
    userId: Types.ObjectId
  ): Promise<{ id: Types.ObjectId; token: string }> {
    const token = randomBytes(32).toString("base64url");
    const ttlDays = this.config.get("REFRESH_TOKEN_TTL_DAYS", { infer: true });
    const row = await this.refreshTokens.create({
      user_id: userId,
      token_hash: hashRefreshToken(token),
      expires_at: new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000),
    });
    return { id: row._id, token };
  }

  /** A successor saved for a rotation that lost a race. */
  private async discard(id: Types.ObjectId): Promise<void> {
    await this.refreshTokens.deleteOne({ _id: id }).exec();
  }
}

type ChainEnd =
  | { kind: "live"; tail: RefreshTokenDocument }
  | { kind: "used" }
  | { kind: "ended" };

function isReplaced(reason: RefreshRevokedReason | null): boolean {
  return reason === "rotated" || reason === "superseded";
}
