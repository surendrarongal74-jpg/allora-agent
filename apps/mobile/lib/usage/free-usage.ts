/** How long until the free budget starts over: minutes under an hour, else whole hours. */
export function resetsIn(resetsAt: string, now = Date.now()): { value: number; unit: "h" | "min" } {
  const minutes = Math.max(1, Math.ceil((new Date(resetsAt).getTime() - now) / 60_000));
  return minutes < 60
    ? { value: minutes, unit: "min" }
    : { value: Math.round(minutes / 60), unit: "h" };
}
