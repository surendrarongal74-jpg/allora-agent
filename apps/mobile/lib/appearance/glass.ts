import type { ColorTokens, ResolvedAppearance } from "@rakazo/ui-tokens";
import { webTokensForAppearance } from "@rakazo/ui-tokens";
import { Platform } from "react-native";

/**
 * The mobile surface theme, matched to the ALLORA web app: the same neutral palette the web
 * reads from tokens.css (near-black #0A0A0A by night, white by day), flat filled surfaces,
 * hairline borders and soft "floating" controls. The module keeps its glass-era names so every
 * caller keeps working; the values are the web ones.
 */
function webSurfaces(appearance: ResolvedAppearance): Partial<ColorTokens> {
  const web = webTokensForAppearance(appearance);
  return {
    // The web's floating controls are tinted with the card colour in dark and the page in light
    // (`--glass-tint` in packages/ui-web/src/styles.css).
    glassFill: appearance === "dark" ? web.card : web.background,
    glassStroke: web.border,
  };
}

/** Web palette for the appearance, with the slots mobile alone reads filled from the web ones. */
export function withGlass(tokens: ColorTokens, appearance: ResolvedAppearance): ColorTokens {
  const { primaryHover: _hover, primaryDisabled: _disabled, ...web } =
    webTokensForAppearance(appearance);
  return { ...tokens, ...web, ...webSurfaces(appearance) };
}

/**
 * The primary action fill (send, call, take over), as the web's default button draws it:
 * the ink colour with the page colour on top. Read at render, so it follows the appearance.
 */
export const glassBrand = {
  get fill() {
    return currentWebTokens().primary;
  },
  get foreground() {
    return currentWebTokens().primaryForeground;
  },
  /** The pulsing live dot and other small accents that carry no text. */
  get accent() {
    return currentWebTokens().statusWorking;
  },
};

// appearance.ts registers its resolver here, so this module stays free of an import cycle.
let currentAppearance: () => ResolvedAppearance = () => "dark";

export function registerAppearanceResolver(resolve: () => ResolvedAppearance) {
  currentAppearance = resolve;
}

function currentWebTokens() {
  return webTokensForAppearance(currentAppearance());
}

/** The page behind the thread and sign-in: the web's flat page colour, no gradient. */
export function glassGradient(appearance: ResolvedAppearance) {
  const page = webTokensForAppearance(appearance).background;
  return { stops: [page, page, page], glow: page, glowOpacity: 0 };
}

/** Edge of a floating control: the web's faint top shine in dark, a 4% edge in light. */
export function glassRim(appearance: ResolvedAppearance) {
  return appearance === "dark"
    ? { bright: "rgba(255, 255, 255, 0.1)", faint: "rgba(255, 255, 255, 0.06)" }
    : { bright: "rgba(0, 0, 0, 0.06)", faint: "rgba(0, 0, 0, 0.04)" };
}

/** A filled surface for cards and replies, as the web draws `bg-muted`: flat, no rim. */
export function glassSurfaceStyle(tokens: ColorTokens, _appearance: ResolvedAppearance) {
  return {
    backgroundColor: tokens.muted,
  } as const;
}

/** The web's floating-control drop (`--glass-drop`): soft on iOS, none on Android. */
export function glassShadow(appearance: ResolvedAppearance) {
  return Platform.OS === "ios"
    ? ({
        shadowColor: "#000000",
        shadowOpacity: appearance === "dark" ? 0.5 : 0.07,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 2 },
      } as const)
    : ({} as const);
}

/** Bubble corners: the web's `rounded-2xl` (16px). */
export const BUBBLE_RADIUS = 16;

/** A chat bubble as the web draws it: `bg-chat-user` for yours, `bg-muted` for replies. */
export function chatBubbleStyle(
  outgoing: boolean,
  tokens: ColorTokens,
  appearance: ResolvedAppearance,
) {
  if (!outgoing) return glassSurfaceStyle(tokens, appearance);
  return {
    backgroundColor: tokens.chatUser,
  } as const;
}

/** The white the press sweep uses. */
export const glassLight = "#FFFFFF";

/** Which appearance a palette is for, read from its ink: light text means dark. */
export function tokensAppearance(tokens: Pick<ColorTokens, "foreground">): ResolvedAppearance {
  const hex = tokens.foreground.replace("#", "");
  if (hex.length < 6) return hex.toUpperCase().startsWith("F") ? "dark" : "light";
  const r = Number.parseInt(hex.slice(0, 2), 16);
  const g = Number.parseInt(hex.slice(2, 4), 16);
  const b = Number.parseInt(hex.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 128 ? "dark" : "light";
}
