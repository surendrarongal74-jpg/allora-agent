import { StatusBar } from "expo-status-bar";
import { useEffect, useRef } from "react";
import { Animated, Easing, Pressable, SafeAreaView, StyleSheet, Text, View } from "react-native";
import { WebView } from "react-native-webview";
import content from "./content.json";

function Welcome() {
  const spin = useRef(new Animated.Value(0)).current;
  const rise = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(Animated.timing(spin, { toValue: 1, duration: 9000, easing: Easing.linear, useNativeDriver: true })).start();
    Animated.timing(rise, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [spin, rise]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  const accent = content.accent || "#7c5cff";
  return (
    <SafeAreaView style={styles.screen}>
      <Animated.View style={[styles.orb, { backgroundColor: accent, transform: [{ rotate }, { perspective: 600 }, { rotateX: "35deg" }] }]} />
      <Animated.View style={{ opacity: rise, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [30, 0] }) }] }}>
        <Text style={styles.title}>{content.title}</Text>
        <Text style={styles.body}>{content.description}</Text>
        <Pressable style={({ pressed }) => [styles.button, { backgroundColor: accent, opacity: pressed ? 0.8 : 1 }]}>
          <Text style={styles.buttonText}>{content.cta || "Get started"}</Text>
        </Pressable>
      </Animated.View>
      <StatusBar style="light" />
    </SafeAreaView>
  );
}

export default function App() {
  if (content.url) {
    return (
      <View style={{ flex: 1, backgroundColor: "#000" }}>
        <StatusBar style="light" />
        <WebView source={{ uri: content.url }} style={{ flex: 1, marginTop: 32 }} allowsBackForwardNavigationGestures />
      </View>
    );
  }
  return <Welcome />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#0a0a0f", alignItems: "center", justifyContent: "center", padding: 28 },
  orb: { width: 180, height: 180, borderRadius: 60, marginBottom: 48, opacity: 0.9 },
  title: { color: "#fff", fontSize: 34, fontWeight: "800", textAlign: "center" },
  body: { color: "rgba(255,255,255,.7)", fontSize: 16, marginTop: 12, textAlign: "center", lineHeight: 23 },
  button: { marginTop: 28, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 28, alignSelf: "center" },
  buttonText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
