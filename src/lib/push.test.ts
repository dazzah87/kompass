import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { b64, fromB64, hashFromUrl, pushSupport, syncDevice, type PushEnv } from './push';

const env = (p: Partial<PushEnv> = {}): PushEnv => ({
  secure: true,
  hasPush: true,
  ios: true,
  standalone: true,
  permission: 'default',
  ...p,
});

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
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    });
    vi.stubGlobal('navigator', {
      serviceWorker: { getRegistration: async () => ({ pushManager: { getSubscription: async () => (hasSub ? { unsubscribe } : null) } }) },
    });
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

describe('currentEnv (Gerät erkennen)', () => {
  afterEach(() => vi.unstubAllGlobals());
  const setup = (
    ua: string,
    extra: { touch?: number; standalone?: boolean; display?: boolean; notification?: string | null; push?: boolean } = {},
  ) => {
    vi.stubGlobal('navigator', {
      userAgent: ua,
      maxTouchPoints: extra.touch ?? 0,
      standalone: extra.standalone,
      ...(extra.push === false ? {} : { serviceWorker: {} }),
    });
    vi.stubGlobal('window', {
      isSecureContext: true,
      ...(extra.push === false ? {} : { PushManager: class {} }),
      ...(extra.notification === null ? {} : { Notification: {} }),
    });
    vi.stubGlobal('matchMedia', () => ({ matches: Boolean(extra.display) }));
    if (extra.notification !== null) vi.stubGlobal('Notification', { permission: extra.notification ?? 'default' });
  };
  it('iPhone als App vom Home-Bildschirm', async () => {
    const { currentEnv } = await import('./push');
    setup('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', { standalone: true, notification: 'granted' });
    expect(currentEnv()).toEqual({ secure: true, hasPush: true, ios: true, standalone: true, permission: 'granted' });
  });
  it('iPad meldet sich als Mac (mit Touch); im Browser ohne Mitteilungen', async () => {
    const { currentEnv } = await import('./push');
    setup('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', { touch: 5, notification: null });
    expect(currentEnv()).toMatchObject({ ios: true, standalone: false, permission: 'none' });
  });
  it('Desktop als installierte App (display-mode), ohne Push-Unterstützung', async () => {
    const { currentEnv } = await import('./push');
    setup('Mozilla/5.0 (X11; Linux x86_64)', { display: true, push: false });
    expect(currentEnv()).toMatchObject({ ios: false, standalone: true, hasPush: false });
  });
});

describe('Erinnerungen ein- und ausschalten', () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });
  const KEY = 'BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
  function browser(opts: { permission?: string; oldKey?: string | null; storedId?: string | null } = {}) {
    const store = new Map<string, string>(opts.storedId ? [['kompass.pushId', opts.storedId]] : []);
    const oldUnsub = vi.fn(async () => true);
    const subscribe = vi.fn(async () => ({
      toJSON: () => ({ endpoint: 'https://web.push.apple.com/x', keys: { p256dh: 'p', auth: 'a' } }),
    }));
    const old =
      opts.oldKey === undefined
        ? null
        : { options: { applicationServerKey: opts.oldKey ? Buffer.from(opts.oldKey, 'base64url') : null }, unsubscribe: oldUnsub };
    const pushManager = { getSubscription: async () => old, subscribe };
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    });
    vi.stubGlobal('Notification', { requestPermission: async () => opts.permission ?? 'granted' });
    vi.stubGlobal('navigator', {
      serviceWorker: { ready: Promise.resolve({ pushManager }), getRegistration: async () => ({ pushManager }) },
    });
    return { store, oldUnsub, subscribe };
  }
  async function load(removed: string[] = []) {
    vi.doMock('../api', () => ({
      api: {
        pushKey: async () => ({ publicKey: KEY }),
        addPushDevice: async () => ({ id: 'dev1' }),
        removePushDevice: async (id: string) => {
          removed.push(id);
        },
      },
    }));
    return import('./push');
  }

  it('einschalten: Erlaubnis, Abo beim Server, Kennung merken', async () => {
    const b = browser();
    const { enablePush } = await load();
    expect(await enablePush()).toBe('dev1');
    expect(b.store.get('kompass.pushId')).toBe('dev1');
    expect(b.subscribe).toHaveBeenCalledOnce();
  });
  it('Mitteilungen abgelehnt ⇒ verständliche Meldung', async () => {
    browser({ permission: 'denied' });
    const { enablePush } = await load();
    await expect(enablePush()).rejects.toThrow(/Mitteilungen nicht erlaubt/);
  });
  it('Server hat neuen Schlüssel ⇒ altes Abo wird ersetzt; gleicher Schlüssel bleibt', async () => {
    const b = browser({ oldKey: 'AAAA' });
    const { enablePush } = await load();
    await enablePush();
    expect(b.oldUnsub).toHaveBeenCalled();
    vi.resetModules();
    const same = browser({ oldKey: KEY });
    const again = await load();
    await again.enablePush();
    expect(same.oldUnsub).not.toHaveBeenCalled();
  });
  it('ausschalten: Abo weg, Kennung vergessen, Server informiert (Fehler dabei egal)', async () => {
    const b = browser({ oldKey: KEY, storedId: 'dev1' });
    const removed: string[] = [];
    const { disablePush } = await load(removed);
    await disablePush();
    expect(b.oldUnsub).toHaveBeenCalled();
    expect(b.store.size).toBe(0);
    expect(removed).toEqual(['dev1']);
  });
});

describe('Mitteilung angetippt (App offen)', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('wechselt zur Seite aus der Mitteilung, ignoriert Fremdes; abmelden räumt auf', async () => {
    const { listenForPushNavigation } = await import('./push');
    let handler: ((e: MessageEvent) => void) | null = null;
    const loc = { origin: 'https://kompass.local', hash: '#/calendar' };
    vi.stubGlobal('location', loc);
    vi.stubGlobal('navigator', {
      serviceWorker: {
        addEventListener: (_: string, f: (e: MessageEvent) => void) => {
          handler = f;
        },
        removeEventListener: () => {
          handler = null;
        },
      },
    });
    const stop = listenForPushNavigation();
    handler!({ data: { type: 'anderes', url: '/#/chores' } } as MessageEvent);
    expect(loc.hash).toBe('#/calendar');
    handler!({ data: { type: 'kompass-open', url: 'https://evil.example/#/chores' } } as MessageEvent);
    expect(loc.hash).toBe('#/calendar');
    handler!({ data: { type: 'kompass-open', url: '/#/chores' } } as MessageEvent);
    expect(loc.hash).toBe('#/chores');
    stop();
    expect(handler).toBeNull();
  });
  it('ohne Service Worker: nichts zu tun', async () => {
    vi.stubGlobal('navigator', {});
    const { listenForPushNavigation, syncDevice } = await import('./push');
    expect(typeof listenForPushNavigation()).toBe('function');
    expect(await syncDevice(['x'])).toBeNull();
  });
});
