import { BUBBLE_RADIUS } from "../../lib/appearance/glass";

/**
 * Your own bubble is a flat `chat-user` fill, as on the web, so it draws no gloss. Kept as a
 * no-op so callers need no change.
 */
export function BubbleGloss(_props: { radius?: number } = { radius: BUBBLE_RADIUS }) {
  return null;
}
