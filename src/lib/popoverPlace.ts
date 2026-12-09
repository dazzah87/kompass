// Menü am Knopf für Safari ohne natives popover (vor iPadOS 17): Lage selbst rechnen, statt abzustürzen.
// Rein: Knopf-Rechteck + Menügröße + Fenster ⇒ linke obere Ecke, wie position-area in forms.css (unter dem Knopf,
// linksbündig; passt es nicht, über dem Knopf bzw. rechtsbündig). Abstand 8 px zum Knopf und zum Rand.

export interface Box { top: number; left: number; right: number; bottom: number }
const GAP = 8;

export const hasNativePopover = (el: HTMLElement) => typeof el.showPopover === 'function';

export function placePopover(anchor: Box, w: number, h: number, vw: number, vh: number, up = false): { top: number; left: number } {
  const below = anchor.bottom + GAP, above = anchor.top - GAP - h;
  const fitsBelow = below + h <= vh - GAP, fitsAbove = above >= GAP;
  const top = up ? (fitsAbove || !fitsBelow ? above : below) : (fitsBelow || !fitsAbove ? below : above);
  const left = anchor.left + w <= vw - GAP ? anchor.left : anchor.right - w;
  return { top: Math.max(GAP, top), left: Math.max(GAP, Math.min(left, vw - GAP - w)) };
}
