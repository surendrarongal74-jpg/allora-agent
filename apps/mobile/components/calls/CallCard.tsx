import { useLingui } from "@lingui/react/macro";
import { accountDisplay } from "@rakazo/core";
import { typeScale } from "@rakazo/ui-tokens";
import { useQuery } from "@tanstack/react-query";
import { AudioModule } from "expo-audio";
import { useKeepAwake } from "expo-keep-awake";
import { useRouter } from "expo-router";
import type { ComponentProps } from "react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Animated, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { currentSessionGeneration, subscribeSessionGeneration } from "../../lib/api/session";
import { startCallBackground, stopCallBackground } from "../../lib/calls/call-background";
import type { CallPhase } from "../../lib/calls/call-session";
import { hangUp, toggleMute, toggleTranscript, useCallSession } from "../../lib/calls/call-session";
import { useMobileTokens } from "../../lib/native/native";
import { accountRpcQuery, queryClient } from "../../lib/query/query";
import { getVoicePlaybackState, subscribeVoicePlayback } from "../../lib/voice/voice";
import { BotAvatar } from "../bots/bot-avatar";
import { GlassIconButton } from "../native/glass-icon-button";
import { GlassSurface } from "../native/glass-surface";
import type { NativeSymbol } from "../native/native-symbol";

const BARS = [8, 14, 20, 27, 20, 14, 8];
const TRANSCRIPT_LINES = 3;
const START_RETRY_MS = 3000;
const START_ATTEMPTS = 20;

function KeepCallAwake() {
  useKeepAwake("rakazo-call");
  return null;
}

export function CallCard() {
  const call = useCallSession();
  const playback = useSyncExternalStore(subscribeVoicePlayback, getVoicePlaybackState);
  const { t } = useLingui();
  const tokens = useMobileTokens();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  useSyncExternalStore(subscribeSessionGeneration, currentSessionGeneration);
  const [serviceStarted, setServiceStarted] = useState(false);
  const serviceStartedFor = useRef<string | null>(null);
  const startSeq = useRef(0);
  const mountedCall = useRef(false);
  mountedCall.current = Boolean(call);

  useEffect(() => () => {
    if (mountedCall.current) void stopCallBackground();
  }, []);

  useEffect(() => {
    if (!call) {
      startSeq.current += 1;
      serviceStartedFor.current = null;
      setServiceStarted(false);
      void stopCallBackground();
      return;
    }
    if (Platform.OS !== "android" || serviceStartedFor.current === call.botId) return;
    startSeq.current += 1;
    const seq = startSeq.current;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    const retry = () => {
      if (cancelled || attempts >= START_ATTEMPTS) return;
      attempts += 1;
      timer = setTimeout(() => void attempt(), START_RETRY_MS);
    };
    const attempt = async () => {
      try {
        const permission = await AudioModule.getRecordingPermissionsAsync();
        if (cancelled || seq !== startSeq.current) return;
        if (!permission.granted) return retry();
        const started = await startCallBackground(call.botName);
        if (cancelled || seq !== startSeq.current) return;
        if (!started) return retry();
        serviceStartedFor.current = call.botId;
        setServiceStarted(true);
      } catch {
        // Keep the screen-awake fallback when the native service is unavailable.
      }
    };
    void attempt();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [call?.botId, call?.botName, call?.phase]);

  if (!call) return null;
  const recentExchanges = call.exchanges.slice(-TRANSCRIPT_LINES);
  const status = call.muted
    ? t`Microphone muted`
    : call.phase === "speaking"
      ? t`Speaking`
      : call.phase === "thinking"
        ? t`Thinking`
        : t`Listening`;
  const caption = call.caption || call.heard;

  return (
    <GlassSurface
      shape="roundedRectangle"
      style={[styles.card, { marginBottom: playback.status === "idle" ? insets.bottom + 8 : 0 }]}
      fallbackStyle={[
        styles.cardFallback,
        { backgroundColor: tokens.glassFill, borderColor: tokens.glassStroke, shadowColor: tokens.foreground },
      ]}
    >
      {Platform.OS !== "android" || !serviceStarted ? <KeepCallAwake /> : null}
      <View style={styles.header}>
        <View style={styles.liveMark}>
          <View style={[styles.liveDot, { backgroundColor: call.muted ? tokens.mutedForeground : tokens.success }]} />
          <Text style={[styles.eyebrow, { color: tokens.mutedForeground }]}>{t`ALLORA VOICE`}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t`Open chat with bot`}
          onPress={() => router.push({ pathname: "/thread", params: { botId: call.botId, name: call.botName } })}
        >
          <Text style={[styles.headerBot, { color: tokens.foreground }]} numberOfLines={1}>{call.botName}</Text>
        </Pressable>
      </View>

      <View style={styles.hero}>
        <VoiceHalo phase={call.phase} muted={call.muted} />
        <View style={styles.avatar}>
          <BotAvatar color={call.botColor} avatarSet={call.botAvatarSet} identity={call.botId} size={82} motion="live" />
        </View>
        <Text style={[styles.status, { color: tokens.foreground }]}>{status}</Text>
        <Text style={[styles.hint, { color: tokens.mutedForeground }]}>
          {call.muted ? t`Turn your microphone back on to speak` : call.phase === "speaking" ? t`You can interrupt anytime` : call.phase === "thinking" ? t`Putting a response together` : t`Go ahead, I'm listening`}
        </Text>
        <Waveform phase={call.phase} muted={call.muted} level={call.inputLevel} />
      </View>

      {caption || call.transcriptOpen ? (
        <View style={[styles.captionPanel, { backgroundColor: tokens.glassFill, borderColor: tokens.glassStroke }]}>
          {call.transcriptOpen ? (
            <>
              <Text style={[styles.captionLabel, { color: tokens.mutedForeground }]}>{t`LIVE TRANSCRIPT`}</Text>
              {Array.from({ length: TRANSCRIPT_LINES }, (_, index) => {
                const exchange = recentExchanges[index];
                return (
                  <Text key={`transcript-${index + 1}`} numberOfLines={2} style={[
                    styles.transcriptLine,
                    { color: exchange?.role === "bot" ? tokens.foreground : tokens.mutedForeground },
                  ]}>{exchange?.text || " "}</Text>
                );
              })}
            </>
          ) : (
            <>
              <Text style={[styles.captionLabel, { color: tokens.mutedForeground }]}>{call.phase === "listening" ? t`YOU` : t`ALLORA`}</Text>
              <Text numberOfLines={3} style={[styles.captionText, { color: tokens.foreground }]}>{caption}</Text>
            </>
          )}
        </View>
      ) : null}

      <View style={styles.actions}>
        <RoundButton label={t`Voice settings`} ios="slider.horizontal.3" android="options-outline" color={tokens.foreground} border={tokens.border} onPress={() => router.push("/voice")} />
        <RoundButton label={t`Transcript`} ios="captions.bubble" android="chatbox-outline" selected={call.transcriptOpen} color={tokens.foreground} border={tokens.border} onPress={toggleTranscript} />
        <RoundButton label={call.muted ? t`Unmute` : t`Mute`} ios={call.muted ? "mic.slash" : "mic"} android={call.muted ? "mic-off-outline" : "mic-outline"} selected={call.muted} color={call.muted ? tokens.mutedForeground : tokens.foreground} border={tokens.border} onPress={toggleMute} />
        <RoundButton label={t`Hang up`} ios="phone.down.fill" android={{ material: "phone-hangup" }} color={tokens.destructiveForeground} border={tokens.destructiveFill} background={tokens.destructiveFill} onPress={hangUp} />
      </View>
    </GlassSurface>
  );
}

function VoiceHalo({ phase, muted }: { phase: CallPhase; muted: boolean }) {
  const tokens = useMobileTokens();
  const reduceMotion = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(0.28)).current;
  useEffect(() => {
    scale.stopAnimation();
    opacity.stopAnimation();
    if (reduceMotion || muted || phase === "thinking") {
      scale.setValue(1);
      opacity.setValue(0.28);
      return;
    }
    const duration = phase === "speaking" ? 650 : 1150;
    const peakScale = phase === "speaking" ? 1.22 : 1.12;
    const animation = Animated.loop(Animated.sequence([
      Animated.parallel([
        Animated.timing(scale, { toValue: peakScale, duration, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.06, duration, useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.timing(scale, { toValue: 1, duration, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.28, duration, useNativeDriver: true }),
      ]),
    ]));
    animation.start();
    return () => animation.stop();
  }, [muted, opacity, phase, reduceMotion, scale]);
  return (
    <View pointerEvents="none" style={styles.haloStage}>
      <Animated.View style={[styles.haloOuter, { borderColor: muted ? tokens.border : tokens.accent, opacity, transform: [{ scale }] }]} />
      <View style={[styles.haloInner, { borderColor: muted ? tokens.border : tokens.glassStroke }]} />
    </View>
  );
}

function RoundButton({
  label, ios, android, color, border, background, selected, onPress,
}: {
  label: string;
  ios: string;
  android: ComponentProps<typeof NativeSymbol>["android"];
  color: string;
  border: string;
  background?: string;
  selected?: boolean;
  onPress: () => void;
}) {
  return (
    <GlassIconButton
      accessibilityLabel={label}
      ios={ios}
      android={android}
      size={48}
      color={color}
      tint={background}
      selected={selected}
      onPress={onPress}
      fallbackStyle={[styles.buttonFallback, { borderColor: border, backgroundColor: background ?? "transparent" }]}
    />
  );
}

function Waveform({ phase, muted, level }: { phase: CallPhase; muted: boolean; level: number }) {
  const tokens = useMobileTokens();
  const reduceMotion = useReducedMotion();
  const values = useRef(BARS.map(() => new Animated.Value(0.28))).current;
  const still = muted || phase !== "listening" || reduceMotion;
  useEffect(() => {
    if (still) {
      for (const value of values) value.setValue(0.28);
      return;
    }
    const duration = phase === "speaking" ? 260 : 520;
    const loops = values.map((value, index) => Animated.loop(Animated.sequence([
      Animated.delay(index * 65),
      Animated.timing(value, { toValue: 1, duration, useNativeDriver: true }),
      Animated.timing(value, { toValue: 0.28, duration, useNativeDriver: true }),
    ])));
    for (const loop of loops) loop.start();
    return () => { for (const loop of loops) loop.stop(); };
  }, [phase, still, values]);
  return (
    <View accessible={false} style={styles.waveform}>
      {BARS.map((height, index) => (
        <Animated.View key={`bar-${index + 1}`} style={{
          width: 4, height, borderRadius: 3,
          backgroundColor: still ? tokens.mutedForeground : tokens.accent,
          transform: [{ scaleY: phase === "listening" && !muted && level !== null ? Math.max(0.16, level * (0.45 + (index % 3) * 0.2)) : (values[index] ?? 1) }],
        }} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: "center", width: 380, maxWidth: "100%", marginTop: 8, padding: 18 },
  cardFallback: { borderRadius: 26, borderWidth: StyleSheet.hairlineWidth, shadowOpacity: 0.2, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  liveMark: { flexDirection: "row", alignItems: "center", gap: 7 },
  liveDot: { width: 7, height: 7, borderRadius: 4 },
  eyebrow: { ...typeScale.caption, letterSpacing: 1.2 },
  headerBot: { ...typeScale.secondary, fontWeight: "600", maxWidth: 150 },
  hero: { alignItems: "center", paddingTop: 22, paddingBottom: 18 },
  haloStage: { position: "absolute", top: 12, width: 136, height: 136, alignItems: "center", justifyContent: "center" },
  haloOuter: { position: "absolute", width: 132, height: 132, borderRadius: 66, borderWidth: 1.5 },
  haloInner: { position: "absolute", width: 112, height: 112, borderRadius: 56, borderWidth: 1 },
  avatar: { width: 100, height: 100, alignItems: "center", justifyContent: "center" },
  status: { ...typeScale.title, marginTop: 14, fontWeight: "700" },
  hint: { ...typeScale.secondary, marginTop: 5, textAlign: "center" },
  waveform: { height: 30, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, marginTop: 15 },
  captionPanel: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 12, gap: 6, marginBottom: 14 },
  captionLabel: { ...typeScale.caption, letterSpacing: 1, fontWeight: "700" },
  captionText: { ...typeScale.body, lineHeight: 21 },
  transcriptLine: { ...typeScale.secondary, lineHeight: 19 },
  actions: { flexDirection: "row", justifyContent: "center", gap: 14, marginTop: 2 },
  buttonFallback: { borderWidth: StyleSheet.hairlineWidth },
});
