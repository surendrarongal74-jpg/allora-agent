import { useLingui } from "@lingui/react/macro";
import { typeScale } from "@rakazo/ui-tokens";
import { useQuery } from "@tanstack/react-query";
import { StyleSheet, Text, View } from "react-native";
import { mobileTokens } from "../../lib/appearance/appearance";
import { native, useThemedStyles } from "../../lib/native/native";
import { accountRpcQuery, queryClient } from "../../lib/query/query";

/** Today's use of the free built-in model against its limits; hidden when there are none. */
export function FreeModelUsage() {
  const { t, i18n } = useLingui();
  const styles = useThemedStyles(createStyles);
  const { data } = useQuery(
    { ...accountRpcQuery("freeModelUsage"), staleTime: 30_000 },
    queryClient,
  );
  if (!data?.limited) return null;
  const count = new Intl.NumberFormat(i18n.locale);
  const resets = data.resetsAt
    ? new Date(data.resetsAt).toLocaleTimeString(i18n.locale, {
        hour: "numeric",
        minute: "2-digit",
      })
    : null;
  const meters = [
    { label: t`Messages`, ...data.requests },
    ...(data.tokens ? [{ label: t`Tokens`, ...data.tokens }] : []),
  ];
  return (
    <View style={styles.card} accessibilityLabel={t`Free model today`}>
      <Text style={styles.title} accessibilityRole="header">{t`Free model today`}</Text>
      {meters.map((meter) => {
        const share = Math.min(1, meter.used / meter.limit);
        return (
          <View key={meter.label} style={styles.meter}>
            <View style={styles.row}>
              <Text style={styles.label}>{meter.label}</Text>
              <Text style={styles.value}>
                {count.format(meter.used)} / {count.format(meter.limit)}
              </Text>
            </View>
            <View
              style={styles.track}
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: meter.limit, now: meter.used }}
            >
              <View
                style={[styles.fill, { width: `${share * 100}%` }, share >= 1 ? styles.full : null]}
              />
            </View>
          </View>
        );
      })}
      <Text style={styles.note}>
        {resets ? `${t`Resets at ${resets}.`} ` : ""}
        {t`Your own model keys are not limited.`}
      </Text>
    </View>
  );
}

function createStyles() {
  const tokens = mobileTokens();
  return StyleSheet.create({
    card: { backgroundColor: native.groupedCell, borderRadius: 16, padding: 16, gap: 12 },
    title: { ...typeScale.cardTitle, color: native.label },
    meter: { gap: 6 },
    row: { flexDirection: "row", justifyContent: "space-between" },
    label: { ...typeScale.secondary, color: native.secondaryLabel },
    value: { ...typeScale.secondary, color: native.label, fontVariant: ["tabular-nums"] },
    track: { height: 6, borderRadius: 3, backgroundColor: native.fill, overflow: "hidden" },
    fill: { height: 6, borderRadius: 3, backgroundColor: tokens.primary },
    full: { backgroundColor: tokens.destructive },
    note: { ...typeScale.footnote, color: native.secondaryLabel },
  });
}
