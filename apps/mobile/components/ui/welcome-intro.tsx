import { useLingui } from "@lingui/react/macro";
import { useTimeout } from "@rakazo/chat-ui/hooks";
import { typeScale } from "@rakazo/ui-tokens";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useReduceMotion } from "../../lib/appearance/motion";
import { useMobileTokens } from "../../lib/native/native";

/** The mascot's width on the native splash (`imageWidth` in app.json), so the hand-off is seamless. */
export const SPLASH_MASCOT_WIDTH = 240;

const MASCOT = require("../../assets/splash-icon.png");
const HOLD_MS = 1900;
const FADE_MS = 420;

/**
 * The welcome that takes over from the native splash on each launch: the mascot bounces up,
 * keeps floating, and introduces the agent, then the screen fades into the app. A tap skips it.
 * `started` turns true once the native splash has hidden; until then it holds the splash frame.
 */
export function WelcomeIntro({ started }: { started: boolean }) {
  const { t } = useLingui();
  const tokens = useMobileTokens();
  const reduceMotion = useReduceMotion();
  const [done, setDone] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const pop = useSharedValue(0);
  const float = useSharedValue(0);
  const line = useSharedValue(0);
  const cover = useSharedValue(1);

  useEffect(() => {
    if (!started) return;
    if (reduceMotion) {
      pop.value = 1;
      line.value = withTiming(1, { duration: 200 });
      return;
    }
    pop.value = withSequence(
      withTiming(-0.06, { duration: 160, easing: Easing.out(Easing.quad) }),
      withSpring(1, { damping: 7, stiffness: 140, mass: 0.8 }),
    );
    float.value = withDelay(
      600,
      withRepeat(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.sin) }), -1, true),
    );
    line.value = withDelay(380, withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) }));
  }, [started, reduceMotion, pop, float, line]);

  useTimeout(() => setLeaving(true), started && !leaving ? HOLD_MS : null);

  useEffect(() => {
    if (!leaving) return;
    cover.value = withTiming(
      0,
      { duration: FADE_MS, easing: Easing.in(Easing.quad) },
      (finished) => {
        if (finished) runOnJS(setDone)(true);
      },
    );
  }, [leaving, cover]);

  const coverStyle = useAnimatedStyle(() => ({ opacity: cover.value }));
  const mascotStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -14 * float.value - 40 * pop.value },
      { scale: 1 + 0.35 * pop.value + 0.25 * (1 - cover.value) },
      { rotate: `${(float.value - 0.5) * 4 * pop.value}deg` },
    ],
  }));
  const lineStyle = useAnimatedStyle(() => ({
    opacity: line.value,
    transform: [{ translateY: 18 * (1 - line.value) }],
  }));

  if (done) return null;
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        styles.center,
        { backgroundColor: tokens.background },
        coverStyle,
      ]}
      pointerEvents={leaving ? "none" : "auto"}
    >
      <Pressable
        style={[StyleSheet.absoluteFill, styles.center]}
        onPress={() => setLeaving(true)}
        accessibilityRole="button"
        accessibilityLabel={t`Skip welcome`}
      >
        <Animated.Image
          source={MASCOT}
          style={[styles.mascot, mascotStyle]}
          accessibilityIgnoresInvertColors
        />
        <Animated.View style={[styles.line, lineStyle]}>
          <Text style={[styles.title, { color: tokens.foreground }]}>{t`I am an AI agent`}</Text>
          <Text style={[styles.subtitle, { color: tokens.mutedForeground }]}>
            {t`powered by ALLORA`}
          </Text>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center", zIndex: 1000 },
  mascot: { width: SPLASH_MASCOT_WIDTH, height: SPLASH_MASCOT_WIDTH },
  line: { position: "absolute", left: 24, right: 24, bottom: "18%", alignItems: "center" },
  title: {
    ...typeScale.title,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: "700",
    textAlign: "center",
  },
  subtitle: { ...typeScale.body, marginTop: 6, textAlign: "center", letterSpacing: 0.2 },
});
