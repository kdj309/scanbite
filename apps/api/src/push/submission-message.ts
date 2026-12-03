import type { MemberVerdict, ProductFoundResponse } from "@foodscanner/shared";
import type { TFunction } from "i18next";
import { SEVERITY_RANK } from "../scoring/evaluate-rules";
import type { NotificationEvent } from "../workers/queue-names";

/** Lock-screen text stays short; the app shows the rest. This also keeps
 *  every notification far under Expo's 4,096-byte limit. */
const MAX_NAMES = 2;
const MAX_PRODUCT_NAME = 60;

export type SubmissionMessage = { title: string; body: string };

/**
 * What a user sees when their photo submission finishes, in their language.
 * For a ready product it carries the household verdict, worst first ("Avoid
 * for Papa · Caution for Amma") — never names someone without a health
 * profile.
 */
export function submissionMessage(
  event: NotificationEvent,
  result: ProductFoundResponse | null,
  t: TFunction
): SubmissionMessage {
  if (event === "failed") {
    return { title: t("push.failedTitle"), body: t("push.failedBody") };
  }
  if (event === "needs_review" || !result) {
    return { title: t("push.reviewTitle"), body: t("push.reviewBody") };
  }
  const title = t("push.ready", {
    name: shorten(result.product.name, MAX_PRODUCT_NAME),
  });
  if (!result.product.has_ingredients) {
    // No ingredients read means no verdict (design 2c); an empty list
    // would otherwise read "Safe for everyone".
    return { title, body: t("push.unread") };
  }
  return { title, body: householdSummary(result.members, t) };
}

function householdSummary(members: MemberVerdict[], t: TFunction): string {
  const checked = members.filter((member) => member.has_health_profile);
  if (checked.length === 0) {
    return t("push.tapToSee");
  }
  const flagged = checked
    .filter((member) => member.verdict.severity !== "green")
    .sort(
      (a, b) =>
        SEVERITY_RANK[b.verdict.severity] - SEVERITY_RANK[a.verdict.severity]
    );
  if (flagged.length === 0) {
    return t("push.safeFor", {
      names: names(
        checked.map((member) => member.name),
        t
      ),
    });
  }
  const shown = flagged.slice(0, MAX_NAMES).map((m) =>
    t("push.verdictFor", {
      severity: t(`severity.${m.verdict.severity}`),
      name: m.name,
    })
  );
  const more = flagged.length - shown.length;
  return [
    ...shown,
    ...(more > 0 ? [t("push.more", { count: more })] : []),
  ].join(" · ");
}

/** "Papa", "Amma & Papa", "Amma, Papa & 2 more". */
function names(list: string[], t: TFunction): string {
  if (list.length <= MAX_NAMES) {
    return list.join(t("push.amp"));
  }
  return t("push.namesMore", {
    names: list.slice(0, MAX_NAMES).join(", "),
    count: list.length - MAX_NAMES,
  });
}

function shorten(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}
