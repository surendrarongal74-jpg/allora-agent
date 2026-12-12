import { useState } from "react";
import { type LayoutChangeEvent, StyleSheet, View } from "react-native";
import Svg, {
  Defs,
  LinearGradient,
  RadialGradient,
  Rect,
  Stop,
} from "react-native-svg";
import { glassGradient } from "../../lib/appearance/glass";
import { useResolvedAppearance } from "../../lib/native/native";

/** The warm gradient the glass surfaces float over. Drawn once, behind everything, untouchable. */
export function GlassBackdrop() {
  const appearance = useResolvedAppearance();
  const { stops, glow, glowOpacity } = glassGradient(appearance);
  // Android's SVG view keeps the size it first drew at when its parent grows (a chat pane going
  // full screen), leaving part of the screen bare. Draw at the measured size and redraw on change.
  const [size, setSize] = useState<{ width: number; height: number } | null>(
    null,
  );
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((prev) =>
      prev && prev.width === width && prev.height === height
        ? prev
        : { width, height },
    );
  };
  return (
    <View
      pointerEvents="none"
      // The middle stop fills the view natively, so any area the SVG has not redrawn yet still
      // matches the gradient instead of showing a bare strip.
      style={[StyleSheet.absoluteFill, { backgroundColor: stops[1] }]}
      onLayout={onLayout}
    >
      {size ? (
        <Svg
          key={`${size.width}x${size.height}`}
          width={size.width}
          height={size.height}
          style={StyleSheet.absoluteFill}
        >
          <Defs>
            <LinearGradient id="glass-backdrop" x1="0" y1="0" x2="0.35" y2="1">
              <Stop offset="0" stopColor={stops[0]} />
              <Stop offset="0.5" stopColor={stops[1]} />
              <Stop offset="1" stopColor={stops[2]} />
            </LinearGradient>
            <RadialGradient
              id="glass-backdrop-glow"
              cx="0.85"
              cy="0.12"
              rx="0.7"
              ry="0.45"
            >
              <Stop offset="0" stopColor={glow} stopOpacity={glowOpacity} />
              <Stop offset="1" stopColor={glow} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x={0} y={0} width={size.width} height={size.height} fill="url(#glass-backdrop)" />
          <Rect x={0} y={0} width={size.width} height={size.height} fill="url(#glass-backdrop-glow)" />
        </Svg>
      ) : null}
    </View>
  );
}
