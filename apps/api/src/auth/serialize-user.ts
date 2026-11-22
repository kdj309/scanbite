import type { User } from "@foodscanner/shared";
import { toIso } from "../common/dates";
import type { UserDocument } from "../database/schemas/user.schema";
import { signInMethod } from "./sign-in-method";

export function serializeUser(user: UserDocument): User {
  return {
    id: user.id as string,
    email: user.email,
    auth_provider: signInMethod(user),
    default_member_id: user.default_member_id
      ? String(user.default_member_id)
      : "",
    created_at: toIso(user.created_at),
    health_consent: user.health_consent
      ? {
          notice_version: user.health_consent.notice_version,
          agreed_at: toIso(user.health_consent.agreed_at),
        }
      : null,
    language: user.language ?? null,
  };
}
