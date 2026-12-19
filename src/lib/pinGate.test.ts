import { afterEach, describe, expect, it, vi } from 'vitest';
import { askPin, ensureParent, mayCreate, onUnlockExtended, setPinAsker, setUnlockedUntil, withPin } from './pinGate';

const pinNeeded = () => new Response(JSON.stringify({ error: 'Nur mit Eltern-PIN', pin: true }), { status: 403 });
const okRes = () => new Response('{"ok":true}', { status: 200 });

afterEach(() => {
  setPinAsker(null);
  setUnlockedUntil(null);
  onUnlockExtended(null);
});

describe('Eltern-PIN in der App', () => {
  it('Server verlängert den Eltern-Modus ⇒ App kennt die neue Restzeit (kein erneutes Fragen)', async () => {
    const heard = vi.fn();
    onUnlockExtended(heard);
    const asker = vi.fn(async () => true);
    setPinAsker(asker);
    await withPin(async () => new Response('{}', { status: 200, headers: { 'X-Parent-Left': '120000' } }));
    expect(heard).toHaveBeenCalledWith(expect.any(Number));
    expect(heard.mock.calls[0]![0]).toBeGreaterThan(Date.now() + 110_000);
    expect(await ensureParent(true)).toBe(true);
    expect(asker).not.toHaveBeenCalled();
    await withPin(async () => okRes()); // ohne Kopfzeile: nichts
    expect(heard).toHaveBeenCalledOnce();
  });
  it('„PIN nötig“ ⇒ fragen, dann einmal wiederholen', async () => {
    const asker = vi.fn(async () => true);
    setPinAsker(asker);
    const run = vi.fn().mockResolvedValueOnce(pinNeeded()).mockResolvedValueOnce(okRes());
    expect((await withPin(run)).status).toBe(200);
    expect(asker).toHaveBeenCalledOnce();
    expect(run).toHaveBeenCalledTimes(2);
  });
  it('abgebrochen ⇒ ursprüngliche Antwort; andere Fehler und „keine Berechtigung“ ohne Frage', async () => {
    const asker = vi.fn(async () => false);
    setPinAsker(asker);
    expect((await withPin(async () => pinNeeded())).status).toBe(403);
    const plain = new Response(JSON.stringify({ error: 'Keine Berechtigung' }), { status: 403 });
    expect((await withPin(async () => plain)).status).toBe(403);
    expect(asker).toHaveBeenCalledOnce();
  });
  it('gleichzeitige Anfragen teilen sich eine Abfrage', async () => {
    let resolve!: (v: boolean) => void;
    const asker = vi.fn(
      () =>
        new Promise<boolean>((r) => {
          resolve = r;
        }),
    );
    setPinAsker(asker);
    const a = askPin(),
      b = askPin();
    resolve(true);
    expect(await Promise.all([a, b])).toEqual([true, true]);
    expect(asker).toHaveBeenCalledOnce();
  });
  it('vor dem Löschen: Eltern-Geräte und entsperrtes Wand-iPad ohne Frage', async () => {
    const asker = vi.fn(async () => true);
    setPinAsker(asker);
    expect(await ensureParent(false)).toBe(true);
    setUnlockedUntil(Date.now() + 60_000);
    expect(await ensureParent(true)).toBe(true);
    expect(asker).not.toHaveBeenCalled();
    setUnlockedUntil(Date.now() - 1);
    expect(await ensureParent(true)).toBe(true);
    expect(asker).toHaveBeenCalledOnce();
  });
  it('Anlege-Knöpfe: Wand-iPad nur im Eltern-Modus oder mit „Kinder dürfen anlegen“', () => {
    expect(mayCreate(false, false)).toBe(false); // Wand-iPad, gesperrt
    expect(mayCreate(true, false)).toBe(true); // Eltern-Gerät oder nach Eltern-PIN
    expect(mayCreate(false, true)).toBe(true); // Kinder dürfen anlegen
  });
});
