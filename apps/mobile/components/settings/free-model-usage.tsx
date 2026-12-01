import { useLingui } from "@lingui/react/macro";
import { typeScale } from "@rakazo/ui-tokens";
import { useQuery } from "@tanstack/react-query";
import { StyleSheet, Text, View } from "react-native";
import { mobileTokens } from "../../lib/appearance/appearance";
import { native, useThemedStyles } from "../../lib/native/native";
import { accountRpcQuery, queryClient } from "../../lib/query/query";
import { resetsIn } from "../../lib/usage/free-usage";

// Lingui shows a message with a placeholder raw ("{left}% left") when that message is not in the
// compiled catalog, so the numbers here are joined in plain code instead.
function resetText(resetsAt: string): { inText: string; atText: string } {
  const reset = resetsIn(resetsAt);
  const inText = reset.unit === "h" ? `${reset.value} h` : `${reset.value} min`;
  let atText = "";
  try {
    atText = new Date(resetsAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  } catch {
    atText = "";
  }
  return { inText, atText };
}

function resetLine(resetsAt: string): string {
  const { inText, atText } = resetText(resetsAt);
  return atText ? `Comes back at ${atText} (in ${inText})` : `Comes back in ${inText}`;
}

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
  const used = 100 - left;
  const comesBack = resetLine(data.resetsAt);
  const usedLine = `Used ${data.credits.used.toLocaleString()} of ${data.credits.limit.toLocaleString()} credits today (${used}%)`;
  const spentLine = `Chat ${data.spent.chat.toLocaleString()} · Images ${data.spent.images.toLocaleString()} · Videos ${data.spent.videos.toLocaleString()}`;
  return (
    <View style={styles.card} accessibilityLabel={t`Free AI today`}>
      <Text style={styles.title} accessibilityRole="header">{t`Free AI today`}</Text>
      <View style={styles.meter}>
        <View style={styles.row}>
          <Text style={styles.label}>{t`Chat, images and videos`}</Text>
          <Text style={styles.value}>{`${left}% left`}</Text>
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
      <Text style={styles.value}>{usedLine}</Text>
      <Text style={styles.note}>{spentLine}</Text>
      <Text style={data.exhausted ? styles.alert : styles.value}>
        {data.exhausted ? `Used up for today. ${comesBack}.` : `${comesBack}.`}
      </Text>
      <Text style={styles.note}>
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
    alert: { ...typeScale.secondary, color: tokens.destructive },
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
  const comesBack = resetLine(data.resetsAt);
  return (
    <View
      style={styles.notice}
      accessibilityRole={data.exhausted ? "alert" : "text"}
      accessibilityLiveRegion="polite"
    >
      <Text style={styles.text}>
        {data.exhausted
          ? `Today's free usage is used up. ${comesBack}.`
          : `${data.percentLeft}% of today's free usage left · ${comesBack}`}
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
