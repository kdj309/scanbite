import type { BuyLink } from "@foodscanner/shared";
import { router } from "expo-router";
import { useState } from "react";
import {
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Button,
  Icon,
  IconButton,
  SeverityBadge,
  Text,
  toneColors,
} from "@/components";
import { openEdit } from "@/features/household/edit-link";
import { healthChecks } from "@/features/household/members";
import { useRuleExplainer } from "@/features/verdict/api";
import { MoreList } from "@/features/verdict/more-list";
import { PersonSwitcher } from "@/features/verdict/person-switcher";
import { decidedParams } from "@/features/verdict/decided";
import { DisclaimerTip } from "@/features/verdict/tip";
import {
  defaultSelection,
  personOptions,
  verdictView,
} from "@/features/verdict/view";
import { WhySheet } from "@/features/verdict/why-sheet";
import type {
  ActionsProps,
  HeroProps,
  ReasonCardProps,
  VegMarkProps,
  VerdictProps,
} from "@/features/verdict/verdict-screen.types";
import { colors, fonts, radii, screenGutter, spacing } from "@/theme";
import { closeScreen } from "@/navigation/close-screen";
import { useTranslation } from "react-i18next";

/** A product's (or label check's) verdict, for each person (design S2, S5, 2d). */
export function Verdict({
  result,
  members,
  scannedFor,
  barcode,
}: VerdictProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [chosen, setChosen] = useState<string>();
  const [whyOpen, setWhyOpen] = useState(false);
  const selected = chosen ?? defaultSelection(result, scannedFor);
  const view = verdictView(result, members, selected, t);
  const options = personOptions(result, members, t);
  const person = members.find((m) => m.id === selected);
  const decided = decidedParams(result, barcode, selected);
  const openDecided =
    decided &&
    (() => router.push({ pathname: "/how-we-decided", params: decided }));

  const explainer =
    useRuleExplainer(view.whyRuleId, person?.id).data ?? undefined;

  return (
    <View style={styles.fill}>
      <ScrollView>
        <Hero
          view={view}
          result={result}
          person={person}
          topInset={insets.top}
          onInfo={openDecided}
        />
        <View style={styles.sheet}>
          <DisclaimerTip />
          {options.length > 2 && (
            <PersonSwitcher
              options={options}
              selected={selected}
              onSelect={setChosen}
            />
          )}
          <ReasonCard
            view={view}
            hasWhy={explainer !== undefined}
            onWhy={() => setWhyOpen(true)}
          />
          {openDecided && (
            <Button
              title={t("verdict2.ingredients")}
              variant="link"
              onPress={openDecided}
              style={styles.detailsLink}
            />
          )}
          <MoreList key={selected} more={view.more} />
        </View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        {result.product.source === "label_check" && view.flagged ? (
          // Not a catalog product: nothing to compare it with. Safe, it
          // gets places to buy below, like any product.
          <Button
            title={t("verdict2.scanAnother")}
            onPress={() =>
              router.replace({
                pathname: "/scan",
                params: scannedFor ? { for: scannedFor } : {},
              })
            }
          />
        ) : (
          <Actions
            view={view}
            person={person}
            buyLinks={result.product.buy_links}
            // No shelf, nothing to compare it with: no better options.
            barcode={result.product.shelf ? barcode : undefined}
          />
        )}
      </View>
      <WhySheet
        explainer={whyOpen ? explainer : undefined}
        forWhom={
          person && person.relationship !== "self"
            ? `${t("verdict.forName", { name: person.name })} · ${healthChecks(person, t).join(", ")}`
            : undefined
        }
        onClose={() => setWhyOpen(false)}
      />
    </View>
  );
}

/** Product first, then the verdict and who it was checked for (design S2). */
function Hero({ view, result, person, topInset, onInfo }: HeroProps) {
  const { t } = useTranslation();
  const addFor = view.addConditionsFor;
  const { product } = result;
  const labelCheck = product.source === "label_check";
  const details = [product.brand, product.quantity].filter(Boolean).join(" · ");
  return (
    <View
      style={[
        styles.hero,
        {
          paddingTop: topInset,
          backgroundColor: toneColors(view.severity).tint,
        },
      ]}
    >
      <View style={styles.bar}>
        <IconButton
          icon="chevronLeft"
          label={t("common.back")}
          onPress={closeScreen}
          style={styles.barButton}
        />
      </View>
      <View style={styles.product}>
        <View style={styles.thumb}>
          {product.image_url ? (
            <Image
              source={{ uri: product.image_url }}
              style={styles.image}
              accessibilityIgnoresInvertColors
            />
          ) : (
            <Icon
              name={labelCheck ? "label" : "package"}
              size={30}
              color={colors.inkSecondary}
            />
          )}
        </View>
        <View style={styles.fill}>
          <Text
            variant="h2"
            accessibilityRole="header"
            numberOfLines={2}
            style={styles.productName}
          >
            {product.name}
          </Text>
          <View style={styles.details}>
            {product.veg !== "unknown" && <VegMark veg={product.veg} />}
            <Text variant="caption" numberOfLines={1} style={styles.fill}>
              {details}
            </Text>
          </View>
          {product.verifying && (
            <Text variant="label" style={styles.verifying}>
              {t("decided.fromAi")}
            </Text>
          )}
          {labelCheck && (
            <View style={styles.fromLabel}>
              <Icon name="label" size={13} color={colors.brandText} />
              <Text variant="label" color="brand">
                {t("decided.fromLabel")}
              </Text>
            </View>
          )}
        </View>
      </View>
      {/* Two fixed lines, so the (i) never moves. */}
      <View style={styles.verdict}>
        {addFor ? (
          // Nothing personal checked: the badge itself is the way to fix it.
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("verdict2.addTheirConditions", {
              badge: view.badge,
            })}
            onPress={() => openEdit(addFor)}
          >
            <SeverityBadge
              severity={view.severity}
              label={view.badge}
              accessible={false}
            />
          </Pressable>
        ) : (
          <SeverityBadge severity={view.severity} label={view.badge} />
        )}
        <View style={styles.checkedRow}>
          <View style={styles.who}>
            <View style={styles.whoInitial}>
              {person ? (
                <Text variant="label" color="onBrand" maxFontSizeMultiplier={1}>
                  {person.relationship === "self"
                    ? t("common.you").charAt(0)
                    : person.name.charAt(0).toUpperCase()}
                </Text>
              ) : (
                <Icon name="family" size={14} color={colors.onBrand} />
              )}
            </View>
            <Text variant="label" numberOfLines={1} style={styles.shrink}>
              {view.checkedFor}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={onInfo ? t("decided.title") : t("decide.title")}
            onPress={onInfo ?? (() => router.push("/how-we-decide"))}
            hitSlop={7}
            style={styles.info}
          >
            <Text variant="label" color="brand">
              i
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

/** The main reason, below "See it for"; its only action is a link. */
function ReasonCard({ view, hasWhy, onWhy }: ReasonCardProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.reason}>
      <Text variant="caption" style={styles.reasonLabel}>
        {view.reasonLabel}
      </Text>
      <Text
        style={[
          styles.reasonTitle,
          { color: toneColors(view.severity).onTint },
        ]}
      >
        {view.title}
      </Text>
      <Text style={styles.reasonLine}>{view.line}</Text>
      {hasWhy && (
        <Button
          title={t("verdict2.whyMatters")}
          variant="link"
          onPress={onWhy}
        />
      )}
    </View>
  );
}

/** The FSSAI veg (green dot) or non-veg (brown triangle) mark. */
function VegMark({ veg }: VegMarkProps) {
  const { t } = useTranslation();
  const color = veg === "veg" ? colors.veg : colors.nonVeg;
  return (
    <View
      accessible
      accessibilityLabel={
        veg === "veg" ? t("verdict2.veg") : t("verdict2.nonVeg")
      }
      style={[styles.veg, { borderColor: color }]}
    >
      <View
        style={
          veg === "veg"
            ? [styles.vegDot, { backgroundColor: color }]
            : [styles.nonVeg, { borderBottomColor: color }]
        }
      />
    </View>
  );
}

export const STORE_NAMES: Record<BuyLink["store"], string> = {
  amazon: "Amazon",
  bigbasket: "BigBasket",
};

/** Flagged: better options. Safe: where to buy, with the disclosure. */
function Actions({ view, person, buyLinks, barcode }: ActionsProps) {
  const { t } = useTranslation();
  if (view.flagged) {
    // Never where to buy something flagged; better options only when
    // there's a shelf to compare it on.
    if (!barcode) {
      return null;
    }
    return (
      <Button
        title={
          person && person.relationship !== "self"
            ? t("verdict2.seeBetterFor", { name: person.name })
            : t("verdict2.seeBetter")
        }
        onPress={() =>
          router.push({ pathname: "/better-options", params: { barcode } })
        }
      />
    );
  }
  if (buyLinks.length === 0) {
    return null;
  }
  return (
    <>
      <View style={styles.buyRow}>
        {buyLinks.map((link, i) => (
          <Button
            key={link.store}
            title={
              i === 0
                ? t("verdict2.buyOn", { store: STORE_NAMES[link.store] })
                : STORE_NAMES[link.store]
            }
            variant={i === 0 ? "primary" : "secondary"}
            onPress={() => void Linking.openURL(link.url)}
            style={styles.fill}
          />
        ))}
      </View>
      {buyLinks.some((link) => link.affiliate) && (
        <Text variant="caption" style={styles.centered}>
          {t("verdict2.commission")}
        </Text>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  centered: { textAlign: "center" },
  hero: { paddingHorizontal: screenGutter, paddingBottom: 34 },
  bar: { flexDirection: "row", paddingVertical: spacing.xs },
  barButton: { backgroundColor: "rgba(255,255,255,0.55)" },
  product: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  thumb: {
    width: 64,
    height: 64,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.sm,
    overflow: "hidden",
    backgroundColor: colors.surface,
  },
  image: { width: "100%", height: "100%" },
  details: { flexDirection: "row", alignItems: "center", gap: 6 },
  verifying: {
    alignSelf: "flex-start",
    marginTop: spacing.xxs,
    paddingVertical: 2,
    paddingHorizontal: spacing.xs,
    borderRadius: radii.pill,
    backgroundColor: colors.mango,
    overflow: "hidden",
  },
  fromLabel: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    marginTop: spacing.xxs,
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: radii.pill,
    backgroundColor: "rgba(255,255,255,0.85)",
  },
  productName: { fontSize: 20, lineHeight: 26 },
  verdict: { alignItems: "flex-start", gap: spacing.xs },
  checkedRow: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "stretch",
    gap: spacing.xs,
  },
  who: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: spacing.xxs,
    paddingLeft: spacing.xxs,
    paddingRight: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: "rgba(255,255,255,0.85)",
    // Never wider than the row, so the (i) after it stays on screen.
    flexShrink: 1,
  },
  shrink: { flexShrink: 1 },
  whoInitial: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.ink,
  },
  info: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.85)",
  },
  reason: {
    gap: spacing.xxs,
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
    borderRadius: 18,
    backgroundColor: colors.surface,
    boxShadow: "0 4px 14px rgba(26,21,35,0.06)",
  },
  reasonLabel: { textTransform: "uppercase", letterSpacing: 0.8 },
  reasonTitle: { fontFamily: fonts.extrabold, fontSize: 20, lineHeight: 26 },
  reasonLine: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22 },
  veg: {
    width: 12,
    height: 12,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  vegDot: { width: 6, height: 6, borderRadius: 3 },
  nonVeg: {
    width: 0,
    height: 0,
    borderLeftWidth: 3.5,
    borderRightWidth: 3.5,
    borderBottomWidth: 6,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
  },
  sheet: {
    gap: spacing.sm,
    marginTop: -26,
    paddingHorizontal: spacing.md,
    paddingTop: 14,
    paddingBottom: spacing.md,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    backgroundColor: colors.background,
  },
  footer: {
    gap: spacing.xs,
    paddingHorizontal: screenGutter,
    paddingTop: 10,
    backgroundColor: colors.background,
  },
  buyRow: { flexDirection: "row", gap: spacing.xs },
  detailsLink: { alignSelf: "flex-start" },
});
