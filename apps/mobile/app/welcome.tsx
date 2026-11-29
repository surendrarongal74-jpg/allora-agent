import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDecay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Defs, RadialGradient, Stop } from "react-native-svg";
import { hapticImpact } from "../lib/native/haptics";

const GREETING = "Hi, I'm ALLORA — your AI agent.";
const RINGS = [0, 60, 120];

/**
 * First screen a new user sees: an interactive 3D orb that spins on its own and
 * follows a drag, a typed greeting, and a small Continue button to sign in.
 */
export default function Welcome() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const size = Math.min(width * 0.72, 320);

  // Continuous spin plus the user's drag; the drag decays back into the spin.
  const spin = useSharedValue(0);
  const dragX = useSharedValue(0);
  const tiltX = useSharedValue(-18);
  const pulse = useSharedValue(0);
  const press = useSharedValue(1);

  useEffect(() => {
    spin.value = withRepeat(withTiming(360, { duration: 9000, easing: Easing.linear }), -1, false);
    pulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 1600, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      false,
    );
  }, [spin, pulse]);

  const pan = Gesture.Pan()
    .onBegin(() => {
      press.value = withSpring(1.06);
    })
    .onChange((event) => {
      dragX.value += event.changeX * 0.6;
      tiltX.value = Math.max(-60, Math.min(60, tiltX.value - event.changeY * 0.4));
    })
    .onFinalize((event) => {
      dragX.value = withDecay({ velocity: event.velocityX * 0.4, deceleration: 0.995 });
      tiltX.value = withSpring(-18, { damping: 9 });
      press.value = withSpring(1);
    });

  const tap = Gesture.Tap()
    .runOnJS(true)
    .onEnd(() => {
      hapticImpact();
      press.value = withSequence(withSpring(1.15), withSpring(1));
      dragX.value = withTiming(dragX.value + 180, { duration: 700, easing: Easing.out(Easing.cubic) });
    });

  const orbStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: press.value * interpolate(pulse.value, [0, 1], [1, 1.04]) },
    ],
  }));
  const glowStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pulse.value, [0, 1], [0.35, 0.7]),
    transform: [{ scale: interpolate(pulse.value, [0, 1], [1, 1.12]) }],
  }));

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.stage}>
        <GestureDetector gesture={Gesture.Simultaneous(pan, tap)}>
          <Animated.View style={[{ width: size, height: size }, orbStyle]}>
            <Animated.View style={[StyleSheet.absoluteFill, glowStyle]}>
              <Svg width={size} height={size}>
                <Defs>
                  <RadialGradient id="glow" cx="50%" cy="50%" r="50%">
                    <Stop offset="0%" stopColor="#7C5CFF" stopOpacity="0.9" />
                    <Stop offset="100%" stopColor="#7C5CFF" stopOpacity="0" />
                  </RadialGradient>
                </Defs>
                <Circle cx={size / 2} cy={size / 2} r={size / 2} fill="url(#glow)" />
              </Svg>
            </Animated.View>
            <Core size={size * 0.46} />
            {RINGS.map((offset) => (
              <Ring
                key={offset}
                size={size * 0.86}
                offset={offset}
                spin={spin}
                dragX={dragX}
                tiltX={tiltX}
              />
            ))}
            {[0, 1, 2, 3].map((index) => (
              <Spark key={index} index={index} size={size} spin={spin} dragX={dragX} tiltX={tiltX} />
            ))}
          </Animated.View>
        </GestureDetector>
        <Typed text={GREETING} />
        <Animated.Text entering={FadeIn.delay(2200).duration(600)} style={styles.hint}>
          Drag or tap me
        </Animated.Text>
      </View>
      <Animated.View entering={FadeInDown.delay(1800).duration(500)} style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.replace("/sign-in")}
          style={({ pressed }) => [styles.continue, pressed && { opacity: 0.75 }]}
        >
          <Text style={styles.continueText}>Continue</Text>
        </Pressable>
      </Animated.View>
    </SafeAreaView>
  );
}

function Core({ size }: { size: number }) {
  return (
    <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id="core" cx="35%" cy="30%" r="75%">
            <Stop offset="0%" stopColor="#FFFFFF" />
            <Stop offset="25%" stopColor="#B9A8FF" />
            <Stop offset="65%" stopColor="#6A3CF0" />
            <Stop offset="100%" stopColor="#1B0F4D" />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill="url(#core)" />
      </Svg>
    </View>
  );
}

type Spin = { value: number };

function Ring({
  size,
  offset,
  spin,
  dragX,
  tiltX,
}: {
  size: number;
  offset: number;
  spin: Spin;
  dragX: Spin;
  tiltX: Spin;
}) {
  const style = useAnimatedStyle(() => ({
    transform: [
      { perspective: 800 },
      { rotateX: `${tiltX.value + 70}deg` },
      { rotateZ: `${offset + spin.value + dragX.value}deg` },
      { rotateY: `${offset}deg` },
    ],
  }));
  return (
    <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
      <Animated.View
        style={[
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderWidth: 2,
            borderColor: offset === 0 ? "#9F8BFF" : offset === 60 ? "#4FD1FF" : "#FF7AD9",
          },
          style,
        ]}
      />
    </View>
  );
}

function Spark({
  index,
  size,
  spin,
  dragX,
  tiltX,
}: {
  index: number;
  size: number;
  spin: Spin;
  dragX: Spin;
  tiltX: Spin;
}) {
  const radius = size * 0.43;
  const style = useAnimatedStyle(() => {
    const angle = ((spin.value * 1.6 + dragX.value + index * 90) * Math.PI) / 180;
    const depth = Math.sin(angle);
    const tilt = Math.cos(((tiltX.value + 70) * Math.PI) / 180);
    return {
      opacity: interpolate(depth, [-1, 1], [0.35, 1]),
      zIndex: depth > 0 ? 2 : 0,
      transform: [
        { translateX: Math.cos(angle) * radius },
        { translateY: depth * radius * tilt },
        { scale: interpolate(depth, [-1, 1], [0.6, 1.3]) },
      ],
    };
  });
  return (
    <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
      <Animated.View style={[styles.spark, style]} />
    </View>
  );
}

function Typed({ text }: { text: string }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (shown >= text.length) return;
    const timer = setTimeout(() => setShown((count) => count + 1), shown === 0 ? 500 : 38);
    return () => clearTimeout(timer);
  }, [shown, text]);
  return (
    <Text accessibilityLabel={text} style={styles.greeting}>
      {text.slice(0, shown)}
      <Text style={styles.caret}>{shown < text.length ? "▍" : ""}</Text>
    </Text>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#0B0820" },
  stage: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 28 },
  center: { alignItems: "center", justifyContent: "center" },
  spark: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#E9E3FF",
    shadowColor: "#B9A8FF",
    shadowOpacity: 0.9,
    shadowRadius: 8,
  },
  greeting: {
    marginTop: 36,
    color: "#F4F1FF",
    fontSize: 24,
    fontWeight: "700",
    textAlign: "center",
    lineHeight: 32,
    minHeight: 64,
  },
  caret: { color: "#9F8BFF" },
  hint: { marginTop: 8, color: "#8C86A8", fontSize: 13 },
  footer: { alignItems: "center", paddingBottom: 28 },
  continue: {
    backgroundColor: "#7C5CFF",
    paddingHorizontal: 28,
    paddingVertical: 11,
    borderRadius: 999,
  },
  continueText: { color: "#FFFFFF", fontSize: 15, fontWeight: "600" },
});
