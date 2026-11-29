import { createContext, createElement, useContext } from "react";
import type * as ReactNative from "react-native";
import type { TextInputProps, TextProps } from "react-native";

/** Inter, linked into the native app by the expo-font plugin in app.json, one file per weight. */
export const APP_FONT_FAMILY = "Inter";

const APP_FONT = { fontFamily: APP_FONT_FAMILY } as const;
// Shared with text-scale.ts, which skips a Text already wrapped here because it wraps a capped one.
const CAPPED = Symbol.for("rakazo.cappedText");
const FONTED = Symbol.for("rakazo.appFontText");

/** Nested Text inherits its parent's font, so only the outermost Text sets the default. */
const InsideText = createContext(false);

/**
 * Gives every Text and TextInput the app font unless its style names another, such as monospace
 * code. Like capTextScaling, it replaces the module's components, so every import gets them; run
 * it after capTextScaling.
 */
export function applyAppFont(reactNative: typeof ReactNative = require("react-native")) {
  const { Text, TextInput } = reactNative;
  if (FONTED in Text) return;
  const AppFontText = Object.assign(
    // biome-ignore lint/correctness/noComponentHookFactories: made once per react-native module, which outlives every render.
    function AppFontText(props: TextProps) {
      if (useContext(InsideText)) return createElement(Text, props);
      return createElement(
        InsideText.Provider,
        { value: true },
        createElement(Text, { ...props, style: [APP_FONT, props.style] }),
      );
    },
    { [FONTED]: true, [CAPPED]: true },
  );
  const AppFontTextInput = Object.assign(
    (props: TextInputProps) =>
      createElement(TextInput, { ...props, style: [APP_FONT, props.style] }),
    TextInput,
  );
  Object.defineProperty(reactNative, "Text", { value: AppFontText, enumerable: true });
  Object.defineProperty(reactNative, "TextInput", { value: AppFontTextInput, enumerable: true });
}
