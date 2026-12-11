/**
 * Interaction patterns worth recreating in a generated project. These are ideas, not packages:
 * no code or registry comes with them, so the agent builds each one itself from the description,
 * usually with the motion package and utility classes the templates already have. Every pattern
 * should respect reduced motion and stay usable by keyboard.
 */

export interface InteractionPattern {
  id: string;
  name: string;
  /** What the person sees and feels. */
  interaction: string;
  /** When it earns its place on a page. */
  use: string;
  /** How to build it with what the templates provide. */
  build: string;
  keywords: readonly string[];
}

export const INTERACTION_PATTERNS: readonly InteractionPattern[] = [
  {
    id: "tactile-button",
    name: "Tactile button",
    interaction:
      "A button with a shaped face and a firm edge that visibly compresses when pressed.",
    use: "A primary action that should feel physical, such as generating or claiming something.",
    build:
      "Layer a face over a darker base; on press, translate the face down and shrink the edge shadow with a short spring.",
    keywords: ["button", "press", "tactile", "physical", "3d", "depth", "cta"],
  },
  {
    id: "scramble-text",
    name: "Scramble text",
    interaction: "Changed text resolves through a brief run of random characters, left to right.",
    use: "Codes, ids, prices or status words that update in place.",
    build:
      "On change, swap unresolved characters for random glyphs on each animation frame until each settles; keep the final text in an aria-live region.",
    keywords: ["text", "scramble", "decrypt", "code", "reveal", "update", "glitch"],
  },
  {
    id: "receipt-printer",
    name: "Receipt printer",
    interaction: "When payment clears, a paper receipt feeds out of a slot line by line.",
    use: "A checkout or purchase success state that should feel rewarding.",
    build:
      "Clip a receipt card inside a slot and animate its height or translateY in steps, with a dashed tear edge.",
    keywords: ["checkout", "payment", "receipt", "success", "purchase", "order", "billing"],
  },
  {
    id: "cassette-player",
    name: "Cassette audio player",
    interaction: "An audio player styled as a tape whose reels turn while it plays.",
    use: "A playful or retro audio, podcast or music preview.",
    build:
      "Rotate two reel elements with a CSS animation paused when stopped; wire play, pause and seek to an audio element.",
    keywords: ["audio", "player", "music", "podcast", "retro", "cassette", "media"],
  },
  {
    id: "hold-to-confirm",
    name: "Hold to confirm",
    interaction:
      "A destructive or deliberate action fills while held and fires when full, then offers a timed undo.",
    use: "Deleting, sending or paying, where a single click is too easy.",
    build:
      "Animate a fill from pointer and key down to up; cancel on release; after firing, show an undo toast with a countdown.",
    keywords: ["confirm", "delete", "destructive", "hold", "undo", "danger", "remove"],
  },
  {
    id: "magnetic-drop-zone",
    name: "Magnetic drop zone",
    interaction: "A file target leans toward an incoming drag before the file is dropped.",
    use: "Uploads where the target should feel inviting.",
    build:
      "On dragover, move and scale the zone toward the pointer with a spring; reset on dragleave; keep a regular file input for keyboard users.",
    keywords: ["upload", "file", "drop", "drag", "dropzone", "attachment"],
  },
  {
    id: "dynamic-button",
    name: "Dynamic button",
    interaction: "A button whose width animates smoothly as its label changes.",
    use: "Buttons that move through states such as Save, Saving and Saved.",
    build:
      "Animate the label with presence transitions and let layout animation resize the button.",
    keywords: ["button", "state", "loading", "label", "saving", "morph"],
  },
  {
    id: "playing-cards",
    name: "Playing cards",
    interaction: "Composable cards in a fanned hand that can be thumbed through and played.",
    use: "Games, choices presented as cards, or browsing a small set.",
    build:
      "Position cards on an arc with rotate and translate; lift the hovered or focused card; animate a played card to the table.",
    keywords: ["cards", "game", "fan", "hand", "deck", "choice"],
  },
  {
    id: "ticket",
    name: "Ticket",
    interaction: "A perforated ticket shape with stacked sections and slight parallax depth.",
    use: "Event passes, bookings, boarding passes and coupons.",
    build:
      "Cut notches with radial-gradient masks, separate sections with a dashed rule, tilt gently with the pointer.",
    keywords: ["ticket", "event", "pass", "booking", "coupon", "boarding"],
  },
  {
    id: "stamp",
    name: "Stamp",
    interaction: "A postage stamp frame with a serrated edge around an image, text or any content.",
    use: "Badges, achievements, postcards and travel themes.",
    build: "Draw the serrated border with a repeating radial-gradient mask around a padded frame.",
    keywords: ["stamp", "badge", "frame", "postcard", "achievement", "travel"],
  },
  {
    id: "scroll-fade-list",
    name: "Scroll fade list",
    interaction: "A compact scrolling list whose edges fade out where content overflows.",
    use: "Long lists inside cards, menus and sidebars.",
    build:
      "Apply a linear-gradient mask at the top and bottom, shown only when there is more to scroll.",
    keywords: ["list", "scroll", "fade", "overflow", "menu", "sidebar"],
  },
  {
    id: "model-selector",
    name: "Advanced option selector",
    interaction:
      "A picker that compares options by their scores and opens settings for the chosen one.",
    use: "Choosing among options with trade-offs, such as plans or AI models.",
    build:
      "A popover or command list with a score bar per option and a settings panel for the selection.",
    keywords: ["selector", "picker", "select", "compare", "model", "plan", "settings"],
  },
  {
    id: "animated-signature",
    name: "Animated signature",
    interaction: "An SVG signature that draws itself when it appears.",
    use: "Personal sites, letters, agreements and about pages.",
    build: "Animate each path's stroke-dashoffset from its length to zero in sequence.",
    keywords: ["signature", "svg", "draw", "handwriting", "personal", "letter"],
  },
  {
    id: "logo-trace-loader",
    name: "Logo trace loader",
    interaction: "A loader that traces a logo's outline, then fills it in.",
    use: "App start and long loads where the brand should show.",
    build:
      "Animate the outline's stroke-dashoffset, then fade in the fill; mark it aria-busy with a text label.",
    keywords: ["loader", "loading", "logo", "spinner", "splash", "brand"],
  },
  {
    id: "iridescent-foil",
    name: "Iridescent foil",
    interaction: "A shimmering foil finish that shifts with scroll and pointer position.",
    use: "Premium cards, collectibles, membership and hero accents.",
    build:
      "Layer conic and linear gradients with a blend mode and drive their position from pointer and scroll variables.",
    keywords: ["foil", "holographic", "shine", "shimmer", "premium", "card", "gradient"],
  },
  {
    id: "detent-knob",
    name: "Detent knob",
    interaction: "A rotary knob that resists at each notch, then clicks into the next.",
    use: "Volume, intensity or any stepped setting that should feel like hardware.",
    build:
      "Map drag and arrow keys to rotation, snap to steps with a spring, expose it as a slider with aria values.",
    keywords: ["knob", "dial", "volume", "slider", "rotary", "control", "audio"],
  },
  {
    id: "contactless-payment",
    name: "Contactless payment",
    interaction: "Tap a card on a reader to pay, with lights, a tick and a chime.",
    use: "Payment demos and checkout success moments.",
    build:
      "Animate a card onto a reader, then sequence status lights and a check mark; play a short sound only after a user gesture.",
    keywords: ["payment", "pay", "card", "checkout", "contactless", "tap", "wallet"],
  },
];

const words = (value: string) => value.toLowerCase().match(/[a-z0-9]+/g) ?? [];

/** Patterns that fit a request, best first, by keyword and name matches. */
export function searchInteractionPatterns(query: string, limit = 3): InteractionPattern[] {
  const asked = new Set(words(query));
  return INTERACTION_PATTERNS.map((pattern, order) => ({
    pattern,
    order,
    score:
      words(pattern.name).filter((word) => asked.has(word)).length * 2 +
      pattern.keywords.filter((keyword) => asked.has(keyword)).length,
  }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, Math.max(1, limit))
    .map(({ pattern }) => pattern);
}
