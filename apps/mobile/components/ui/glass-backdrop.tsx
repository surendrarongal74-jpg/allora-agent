import { StyleSheet, View } from "react-native";
import { glassGradient } from "../../lib/appearance/glass";
import { useResolvedAppearance } from "../../lib/native/native";

/**
 * The page behind the chat and sign-in. The web app draws them on its flat page colour, so this
 * is a plain fill now; it stays a component so screens keep one place to change it.
 */
export function GlassBackdrop() {
  const appearance = useResolvedAppearance();
  const { stops } = glassGradient(appearance);
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: stops[1] }]}
    />
  );
}
