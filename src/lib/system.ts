// Vollbild und Display-Wachhaltung (Safari/iPadOS-tauglich, mit Fallbacks)
import { createWakeKeeper } from './wakeLock';

type FsDoc = Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => Promise<void> };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };

export const isStandalone = () =>
  (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;

export const fullscreenSupported = () => {
  const el = document.documentElement as FsEl;
  return Boolean(el.requestFullscreen || el.webkitRequestFullscreen);
};

export const isFullscreen = () => Boolean(document.fullscreenElement || (document as FsDoc).webkitFullscreenElement);

export async function toggleFullscreen() {
  const d = document as FsDoc;
  if (isFullscreen()) return (d.exitFullscreen ?? d.webkitExitFullscreen)?.call(d);
  const el = document.documentElement as FsEl;
  return (el.requestFullscreen ?? el.webkitRequestFullscreen)?.call(el);
}

// Wachhalten: Logik in wakeLock.ts. Safari erlaubt das Anfordern nur direkt nach einem Tippen –
// darum bei jedem Tippen/jeder Taste nachfassen (Capture: auch wenn ein Knopf das Ereignis stoppt).
const keeper = createWakeKeeper('wakeLock' in navigator ? navigator.wakeLock : undefined);
for (const t of ['pointerdown', 'click', 'keydown'] as const) document.addEventListener(t, keeper.poke, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keeper.poke(); });

/** Kann dieser Browser den Bildschirm wachhalten? (braucht https:// bzw. localhost) */
export const wakeSupported = () => window.isSecureContext && 'wakeLock' in navigator;
export const isAwake = keeper.isAwake;
export const subscribeAwake = keeper.subscribe;
export const setWantAwake = keeper.setWant;
/** Ruhemodus an/aus: an = Wachhaltung freigeben, aus = wieder anfordern (wenn gewuenscht). */
export const setResting = keeper.setResting;
