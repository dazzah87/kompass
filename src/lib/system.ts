// Vollbild und Display-Wachhaltung (Safari/iPadOS-tauglich, mit Fallbacks)
import { holdAwake } from './quiet';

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

let lock: WakeLockSentinel | null = null;

/** Haelt das Display an. Benoetigt HTTPS (oder localhost) und ein Nutzer-Tippen. */
export async function keepAwake(): Promise<boolean> {
  try {
    if (!('wakeLock' in navigator)) return false;
    lock = await navigator.wakeLock.request('screen');
    lock.addEventListener('release', () => { lock = null; });
    return true;
  } catch {
    return false;
  }
}

export const isAwake = () => lock !== null;

let wantAwake = false;
let resting = false;
const apply = () => {
  if (holdAwake(wantAwake, resting)) { if (!lock) void keepAwake(); } else void lock?.release();
};
// Nach App-Wechsel bzw. Aufwachen (Tab wieder sichtbar) Sperre erneut anfordern.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && holdAwake(wantAwake, resting)) void keepAwake();
});
export function setWantAwake(v: boolean) {
  wantAwake = v;
  apply();
}
/** Ruhemodus an/aus: an = Wachhaltung freigeben, aus = wieder anfordern (wenn gewuenscht). */
export function setResting(v: boolean) {
  if (resting === v) return;
  resting = v;
  apply();
}
