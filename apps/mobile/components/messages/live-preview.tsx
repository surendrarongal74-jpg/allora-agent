import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { WebView } from "react-native-webview";
import { useMobileTokens } from "../../lib/native/native";

/**
 * A site or app the bot is running, live inside its reply. The WebView fills the message width;
 * the bar opens it in the browser or reloads it.
 */
export function LivePreview({ url }: { url: string }) {
  const { t } = useLingui();
  const colors = useMobileTokens();
  const [generation, setGeneration] = useState(0);
  const host = new URL(url).host;
  return (
    <View style={[styles.frame, { borderColor: colors.border, backgroundColor: colors.card }]}>
      <View style={[styles.bar, { borderColor: colors.border, backgroundColor: colors.muted }]}>
        <View style={[styles.dot, { backgroundColor: colors.success }]} />
        <Text numberOfLines={1} style={[styles.host, { color: colors.mutedForeground }]}>
          {host}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t`Reload preview`}
          hitSlop={8}
          onPress={() => setGeneration((value) => value + 1)}
        >
          <Text style={[styles.action, { color: colors.foreground }]}>↻</Text>
        </Pressable>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t`Open preview in browser`}
          hitSlop={8}
          onPress={() => void Linking.openURL(url)}
        >
          <Text style={[styles.action, { color: colors.foreground }]}>↗</Text>
        </Pressable>
      </View>
      <WebView
        key={generation}
        source={{ uri: url }}
        style={styles.web}
        originWhitelist={["https://*", "http://*"]}
        javaScriptEnabled
        domStorageEnabled
        allowsInlineMediaPlayback
        nestedScrollEnabled
        setSupportMultipleWindows={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, overflow: "hidden", marginVertical: 8 },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  host: { flex: 1, fontSize: 13 },
  action: { fontSize: 16, paddingHorizontal: 4 },
  web: { height: 460, backgroundColor: "transparent" },
});
