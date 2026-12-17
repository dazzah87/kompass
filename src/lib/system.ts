// Vollbild und Display-Wachhaltung (Safari/iPadOS)
import { createWakeKeeper } from './wakeLock';

export const isStandalone = () =>
  (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;

/** Vollbild ohne webkit-Präfix: Safari auf dem iPad kann es seit 16.4 (Ziel ab Safari 16). iPhone-Safari kann gar kein
 *  Vollbild für Seiten – dann fehlt requestFullscreen und der Knopf bleibt aus. */
export const fullscreenSupported = () => typeof document.documentElement.requestFullscreen === 'function';

export const isFullscreen = () => Boolean(document.fullscreenElement);

export async function toggleFullscreen() {
  if (isFullscreen()) return document.exitFullscreen();
  return document.documentElement.requestFullscreen();
}

// Wachhalten: Logik in wakeLock.ts. Safari erlaubt das Anfordern nur direkt nach einem Tippen –
// darum bei jedem Tippen/jeder Taste nachfassen (Capture: auch wenn ein Knopf das Ereignis stoppt).
const keeper = createWakeKeeper('wakeLock' in navigator ? navigator.wakeLock : undefined);
for (const t of ['pointerdown', 'click', 'keydown'] as const) document.addEventListener(t, keeper.poke, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') keeper.poke();
});

/** Kann dieser Browser den Bildschirm wachhalten? (braucht https:// bzw. localhost) */
export const wakeSupported = () => window.isSecureContext && 'wakeLock' in navigator;
export const isAwake = keeper.isAwake;
export const subscribeAwake = keeper.subscribe;
export const setWantAwake = keeper.setWant;
/** Ruhemodus an/aus: an = Wachhaltung freigeben, aus = wieder anfordern (wenn gewuenscht). */
export const setResting = keeper.setResting;
