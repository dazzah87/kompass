// Eltern-PIN als Modul – ohne HTTP: Regeln, Bremse, Eltern-Modus und Sperre direkt geprüft.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Context } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { clearPin, extendPin, lockPin, pinStatus, resetParentPinForTest, resetPinLock, setPin, unlockPin } from './parentPin.ts';
import { getDb, initStore } from './store.ts';
import { resetLoginThrottle, throttleKeys } from './throttle.ts';

/** Anfrage von einem Gerät hinter dem Proxy (wie `tailscale serve`) */
const from = (ip: string) => ({ req: { header: (n: string) => (n === 'x-forwarded-for' ? ip : undefined) } }) as unknown as Context;
const wall = from('100.64.0.5');

beforeEach(() => {
  initStore(mkdtempSync(join(tmpdir(), 'kompass-pin-')));
  resetLoginThrottle();
  resetParentPinForTest();
});

describe('Eltern-PIN (Modul)', () => {
  it('festlegen und löschen nur am eigenen Gerät, 4–6 Ziffern, nur als Hash', async () => {
    expect(await setPin('display', '4711')).toMatchObject({ ok: false, status: 403 });
    expect(await setPin('parent', '12')).toMatchObject({ ok: false, status: 400 });
    expect(await setPin('parent', '4711')).toEqual({ ok: true });
    expect(getDb().parentPin).not.toContain('4711');
    expect(clearPin('display')).toMatchObject({ ok: false, status: 403 });
    expect(clearPin('admin')).toEqual({ ok: true });
    expect(pinStatus('s1').set).toBe(false);
  });

  it('richtige PIN öffnet den Eltern-Modus der Sitzung; neue PIN schließt ihn wieder', async () => {
    expect(await unlockPin(wall, 's1', '4711')).toMatchObject({ ok: false, status: 400 }); // noch keine PIN
    await setPin('parent', '4711');
    expect(await unlockPin(wall, 's1', '0000')).toMatchObject({ ok: false, status: 401 });
    const r = await unlockPin(wall, 's1', '4711', 1_000);
    expect(r).toEqual({ ok: true, left: 120_000 });
    expect(pinStatus('s1', 1_000).left).toBe(120_000);
    expect(pinStatus('s2', 1_000).left).toBeNull(); // andere Sitzung bleibt zu
    await setPin('parent', '9999');
    expect(pinStatus('s1').left).toBeNull();
  });

  it('nach 5 Fehlversuchen gesperrt; nur Eltern am eigenen Gerät heben auf', async () => {
    await setPin('parent', '4711');
    for (let i = 0; i < 5; i++) await unlockPin(wall, 's1', '0000');
    const locked = await unlockPin(wall, 's1', '4711');
    expect(locked).toMatchObject({ ok: false, status: 429, retryAfter: 60 });
    expect(pinStatus('s1').locked).toBeGreaterThan(0);
    expect(resetPinLock('display')).toMatchObject({ ok: false, status: 403 });
    expect(resetPinLock('parent')).toEqual({ ok: true });
    expect(pinStatus('s1').locked).toBe(0);
    expect(await unlockPin(wall, 's1', '4711')).toMatchObject({ ok: true });
  });

  it('PIN-Zähler am Merkmal erkannt: Aufheben lässt Login-Zähler stehen', async () => {
    expect(throttleKeys(wall, 'pin').every((k) => k.pin)).toBe(true);
    expect(throttleKeys(wall, 'login', 'nutzer1').some((k) => k.pin)).toBe(false);
  });

  it('Tippen verlängert nur einen offenen Eltern-Modus; sperren beendet ihn', async () => {
    await setPin('parent', '4711');
    expect(extendPin('s1')).toEqual({ left: null }); // nicht entsperrt ⇒ öffnet nichts
    await unlockPin(wall, 's1', '4711', 0);
    expect(extendPin('s1', 60_000)).toEqual({ left: 120_000 });
    lockPin('s1');
    expect(pinStatus('s1').left).toBeNull();
  });
});
