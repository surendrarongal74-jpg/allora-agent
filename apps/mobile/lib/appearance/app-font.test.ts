import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type * as ReactNative from "react-native";
import type { StyleProp, TextProps, TextStyle } from "react-native";
import { describe, expect, it } from "vitest";
import { APP_FONT_FAMILY, applyAppFont } from "./app-font";

function fontOf(style: StyleProp<TextStyle>): string | undefined {
  if (!style) return undefined;
  if (Array.isArray(style)) {
    return style.reduce<string | undefined>((font, entry) => fontOf(entry) ?? font, undefined);
  }
  return (style as TextStyle).fontFamily;
}

function fakeReactNative() {
  const Text = ({ children, style }: TextProps) =>
    createElement("rn-text", { "data-font": fontOf(style) ?? "inherit" }, children);
  const TextInput = ({ style }: TextProps) =>
    createElement("rn-text-input", { "data-font": fontOf(style) });
  const reactNative = { Text, TextInput } as unknown as typeof ReactNative;
  return reactNative;
}

describe("applyAppFont", () => {
  it("sets the app font on outer Text and TextInput, and lets nested Text inherit", () => {
    const reactNative = fakeReactNative();
    applyAppFont(reactNative);
    const markup = renderToStaticMarkup(
      createElement(reactNative.Text, null, createElement(reactNative.Text, null, "inner")),
    );
    expect(markup).toBe(
      `<rn-text data-font="${APP_FONT_FAMILY}"><rn-text data-font="inherit">inner</rn-text></rn-text>`,
    );
    expect(renderToStaticMarkup(createElement(reactNative.TextInput))).toContain(
      `data-font="${APP_FONT_FAMILY}"`,
    );
  });

  it("keeps a font the style names, such as monospace code", () => {
    const reactNative = fakeReactNative();
    applyAppFont(reactNative);
    const markup = renderToStaticMarkup(
      createElement(reactNative.Text, { style: { fontFamily: "Menlo" } }, "code"),
    );
    expect(markup).toContain('data-font="Menlo"');
  });

  it("wraps only once", () => {
    const reactNative = fakeReactNative();
    applyAppFont(reactNative);
    const wrapped = reactNative.Text;
    applyAppFont(reactNative);
    expect(reactNative.Text).toBe(wrapped);
  });
});
