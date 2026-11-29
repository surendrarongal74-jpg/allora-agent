import { useLingui } from "@lingui/react/macro";
import { typeScale } from "@rakazo/ui-tokens";
import { useQuery } from "@tanstack/react-query";
import { StyleSheet, Text, View } from "react-native";
import { mobileTokens } from "../../lib/appearance/appearance";
import { native, useThemedStyles } from "../../lib/native/native";
import { accountRpcQuery, queryClient } from "../../lib/query/query";
import { resetsIn } from "../../lib/usage/free-usage";

/** The share of today's free AI budget left, shared by chat, images and videos. */
export function FreeModelUsage() {
  const { t } = useLingui();
  const styles = useThemedStyles(createStyles);
  const { data } = useQuery(
    { ...accountRpcQuery("freeModelUsage"), staleTime: 30_000 },
    queryClient,
  );
  if (!data?.limited) return null;
  const left = data.percentLeft;
  const reset = resetsIn(data.resetsAt);
  const when = reset.unit === "h" ? t`${reset.value} h` : t`${reset.value} min`;
  const used = 100 - left;
  return (
    <View style={styles.card} accessibilityLabel={t`Free AI today`}>
      <Text style={styles.title} accessibilityRole="header">{t`Free AI today`}</Text>
      <View style={styles.meter}>
        <View style={styles.row}>
          <Text style={styles.label}>{t`Chat, images and videos`}</Text>
          <Text style={styles.value}>{t`${left}% left`}</Text>
        </View>
        <View
          style={styles.track}
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: 100, now: used }}
        >
          <View
            style={[
              styles.fill,
              { width: `${used}%` },
              data.exhausted ? styles.full : data.low ? styles.low : null,
            ]}
          />
        </View>
      </View>
      <Text style={styles.note}>
        {data.exhausted
          ? t`Today's free usage is used up. It resets in ${when}.`
          : t`${left}% of daily usage left, resets in ${when}.`}{" "}
        {t`Images and videos use more than messages. Your own model keys are not limited.`}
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
    low: { backgroundColor: tokens.warning },
    full: { backgroundColor: tokens.destructive },
    note: { ...typeScale.footnote, color: native.secondaryLabel },
  });
}

/**
 * A quiet line above the chat input when today's free usage is low or used up, so the limit
 * never comes as a surprise. Hidden when there is plenty left or no budget is set.
 */
export function FreeUsageChatNotice() {
  const { t } = useLingui();
  const styles = useThemedStyles(createNoticeStyles);
  const { data } = useQuery(
    { ...accountRpcQuery("freeModelUsage"), staleTime: 60_000, refetchInterval: 120_000 },
    queryClient,
  );
  if (!data?.limited || !(data.low || data.exhausted)) return null;
  const reset = resetsIn(data.resetsAt);
  const when = reset.unit === "h" ? t`${reset.value} h` : t`${reset.value} min`;
  return (
    <View
      style={styles.notice}
      accessibilityRole={data.exhausted ? "alert" : "text"}
      accessibilityLiveRegion="polite"
    >
      <Text style={styles.text}>
        {data.exhausted
          ? t`You've used today's free usage. It resets in ${when}.`
          : t`${data.percentLeft}% of daily usage left · resets in ${when}`}
      </Text>
    </View>
  );
}

function createNoticeStyles() {
  const tokens = mobileTokens();
  return StyleSheet.create({
    notice: {
      alignSelf: "center",
      marginBottom: 8,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: native.fill,
    },
    text: { ...typeScale.footnote, color: tokens.warning, textAlign: "center" },
  });
}
