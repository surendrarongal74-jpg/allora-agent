import type { StyleProp, ViewStyle } from "react-native";
import { StyleSheet, View } from "react-native";
import { glassRim } from "../../lib/appearance/glass";
import { useResolvedAppearance } from "../../lib/native/native";

/**
 * The edge of a floating control where native glass is unavailable, drawn the way the web app's
 * `glass` utility draws it: a faint top shine in dark, a 4% hairline edge in light. Sits behind
 * the surface's content and takes no touches.
 */
export function LiquidRim({
  shape = "capsule",
  cornerRadius = 22,
  radius: drawnRadius,
}: {
  shape?: "capsule" | "circle" | "roundedRectangle";
  cornerRadius?: number;
  /** The corner radius the surface is actually drawn with; wins over `shape`. */
  radius?: number;
}) {
  const appearance = useResolvedAppearance();
  const rim = glassRim(appearance);
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          borderRadius: drawnRadius || (shape === "roundedRectangle" ? cornerRadius : 999),
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: rim.faint,
          borderTopColor: rim.bright,
        },
      ]}
    />
  );
}

/** The corner radius the fallback view is drawn with, so the rim follows its edge. */
export function drawnRadius(
  style: StyleProp<ViewStyle>,
  fallbackStyle: StyleProp<ViewStyle>,
): number {
  const radius = StyleSheet.flatten([style, fallbackStyle])?.borderRadius;
  return typeof radius === "number" ? radius : 0;
}
