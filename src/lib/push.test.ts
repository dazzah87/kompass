import { afterEach, describe, expect, it, vi } from 'vitest';
import { b64, fromB64, hashFromUrl, pushSupport, syncDevice, type PushEnv } from './push';

const env = (p: Partial<PushEnv> = {}): PushEnv => ({ secure: true, hasPush: true, ios: true, standalone: true, permission: 'default', ...p });

describe('pushSupport', () => {
  it('sagt, was zu tun ist', () => {
    expect(pushSupport(env())).toBe('ok');
    expect(pushSupport(env({ secure: false }))).toBe('insecure');
    expect(pushSupport(env({ standalone: false }))).toBe('install'); // iPhone in Safari
    expect(pushSupport(env({ ios: false, standalone: false }))).toBe('ok'); // Mac/Android im Browser
    expect(pushSupport(env({ hasPush: false }))).toBe('unsupported');
    expect(pushSupport(env({ permission: 'none' }))).toBe('unsupported');
    expect(pushSupport(env({ permission: 'denied' }))).toBe('denied');
  });
});

describe('base64url', () => {
  it('hin und zurueck, auch mit - und _', () => {
    const bytes = Uint8Array.from([0, 251, 255, 62, 63, 4, 1]);
    expect(b64(bytes)).toBe(Buffer.from(bytes).toString('base64url'));
    expect([...fromB64(b64(bytes))]).toEqual([...bytes]);
    expect([...fromB64(b64(bytes.buffer))]).toEqual([...bytes]);
    expect(b64(null)).toBe('');
  });
});

describe('syncDevice', () => {
  function stub(hasSub: boolean, storedId: string | null) {
    const store = new Map<string, string>(storedId ? [['kompass.pushId', storedId]] : []);
    const unsubscribe = vi.fn(async () => true);
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
    vi.stubGlobal('navigator', { serviceWorker: { getRegistration: async () => ({ pushManager: { getSubscription: async () => (hasSub ? { unsubscribe } : null) } }) } });
    return { store, unsubscribe };
  }
  afterEach(() => vi.unstubAllGlobals());

  it('bleibt eingeschaltet, wenn der Server das Gerät kennt', async () => {
    const s = stub(true, 'd1');
    expect(await syncDevice(['d1', 'd2'])).toBe('d1');
    expect(s.unsubscribe).not.toHaveBeenCalled();
  });

  it('anderswo entfernt oder abgelaufen ⇒ auch hier aus (statt falsch „Eingeschaltet“)', async () => {
    const s = stub(true, 'd1');
    expect(await syncDevice(['d2'])).toBeNull();
    expect(s.unsubscribe).toHaveBeenCalled();
    expect(s.store.size).toBe(0);
  });

  it('ohne Abo im Browser aus, gemerkte Kennung wird vergessen', async () => {
    const s = stub(false, 'd1');
    expect(await syncDevice(['d1'])).toBeNull();
    expect(s.store.size).toBe(0);
  });
});

describe('hashFromUrl', () => {
  const o = 'https://kompass.example.ts.net';
  it('nur eigene Adresse, sonst nichts', () => {
    expect(hashFromUrl('/#/chores', o)).toBe('#/chores');
    expect(hashFromUrl(`${o}/#/lists`, o)).toBe('#/lists');
    expect(hashFromUrl('/', o)).toBe('#/');
    expect(hashFromUrl('https://evil.example/#/chores', o)).toBeNull();
    expect(hashFromUrl(42, o)).toBeNull();
  });
});
