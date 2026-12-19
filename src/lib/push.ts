// Erinnerungen auf diesem Geraet: kann es Push? Einschalten (Erlaubnis + Abo) und Ausschalten.
import { api } from '../api';

export type PushSupport = 'ok' | 'install' | 'insecure' | 'unsupported' | 'denied';

export interface PushEnv {
  secure: boolean;
  hasPush: boolean;
  /** iPhone/iPad: Push nur aus der App auf dem Home-Bildschirm */
  ios: boolean;
  standalone: boolean;
  permission: NotificationPermission | 'none';
}

/** Rein: was der Nutzer als Naechstes tun muss */
export function pushSupport(e: PushEnv): PushSupport {
  if (!e.secure) return 'insecure';
  if (e.ios && !e.standalone) return 'install';
  if (!e.hasPush || e.permission === 'none') return 'unsupported';
  if (e.permission === 'denied') return 'denied';
  return 'ok';
}

export function currentEnv(): PushEnv {
  const ua = navigator.userAgent;
  return {
    secure: window.isSecureContext,
    hasPush: 'serviceWorker' in navigator && 'PushManager' in window,
    ios: /iPhone|iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1),
    standalone: (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches,
    permission: 'Notification' in window ? Notification.permission : 'none',
  };
}

const ID_KEY = 'kompass.pushId';
const readId = () => {
  try {
    return localStorage.getItem(ID_KEY);
  } catch {
    return null;
  }
};
const writeId = (v: string | null) => {
  try {
    if (v) localStorage.setItem(ID_KEY, v);
    else localStorage.removeItem(ID_KEY);
  } catch {
    /* privat */
  }
};

/** Server-Kennung dieses Geraets, wenn hier eingeschaltet UND dem Server bekannt (`known` = Liste vom Server).
 *  Kennt der Server es nicht mehr (anderswo entfernt, abgemeldet, abgelaufen), wird es auch hier ausgeschaltet –
 *  ein bewusstes Entfernen soll nicht still rueckgaengig gemacht werden. */
export async function syncDevice(known: string[]): Promise<string | null> {
  if (!('serviceWorker' in navigator)) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager?.getSubscription();
  const id = readId();
  if (sub && id && known.includes(id)) return id;
  await sub?.unsubscribe();
  writeId(null);
  return null;
}

/** Muss direkt aus einem Tippen kommen (Vorgabe von iOS) */
export async function enablePush(): Promise<string> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted')
    throw new Error('Mitteilungen nicht erlaubt – in den iPhone-Einstellungen unter Mitteilungen → Kompass einschalten.');
  const reg = await navigator.serviceWorker.ready;
  const { publicKey } = await api.pushKey();
  const old = await reg.pushManager.getSubscription();
  // Schluessel des Servers geaendert (z. B. neue Datenbank) -> neu abonnieren
  if (old && b64(old.options.applicationServerKey) !== publicKey) await old.unsubscribe();
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromB64(publicKey) });
  const dev = await api.addPushDevice(sub.toJSON());
  writeId(dev.id);
  return dev.id;
}

export async function disablePush(): Promise<void> {
  const id = readId();
  const reg = await navigator.serviceWorker.getRegistration();
  await (await reg?.pushManager.getSubscription())?.unsubscribe();
  writeId(null);
  if (id) await api.removePushDevice(id).catch(() => undefined);
}

export function fromB64(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(
    s
      .replace(/-/g, '+')
      .replace(/_/g, '/')
      .padEnd(Math.ceil(s.length / 4) * 4, '='),
  );
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function b64(buf: ArrayBuffer | ArrayBufferView | null | undefined): string {
  if (!buf) return '';
  const bytes = buf instanceof ArrayBuffer ? new Uint8Array(buf) : new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/** Ziel aus einer Mitteilung (nur eigene Adresse) ⇒ Seiten-Anker wie „#/chores“; sonst null */
export function hashFromUrl(url: unknown, origin: string): string | null {
  if (typeof url !== 'string') return null;
  try {
    const u = new URL(url, origin);
    if (u.origin !== origin) return null;
    return u.hash.startsWith('#/') ? u.hash : '#/';
  } catch {
    return null;
  }
}

/** Mitteilung angetippt, waehrend Kompass offen ist: zur passenden Seite wechseln */
export function listenForPushNavigation(): () => void {
  if (!('serviceWorker' in navigator)) return () => undefined;
  const on = (e: MessageEvent) => {
    if (e.data?.type !== 'kompass-open') return;
    const hash = hashFromUrl(e.data.url, location.origin);
    if (hash && hash !== location.hash) location.hash = hash;
  };
  navigator.serviceWorker.addEventListener('message', on);
  return () => navigator.serviceWorker.removeEventListener('message', on);
}
