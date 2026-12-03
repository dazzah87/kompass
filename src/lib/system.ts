// Vollbild und Display-Wachhaltung (Safari/iPadOS-tauglich, mit Fallbacks)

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

// Nach App-Wechsel (Tab wieder sichtbar) Sperre erneut anfordern.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && wantAwake) void keepAwake();
});
let wantAwake = false;
export function setWantAwake(v: boolean) {
  wantAwake = v;
  if (v) void keepAwake();
  else void lock?.release();
}
