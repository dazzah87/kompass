import { afterEach, describe, expect, it, vi } from 'vitest';
import { askPin, ensureParent, setPinAsker, setUnlockedUntil, withPin } from './pinGate';

const pinNeeded = () => new Response(JSON.stringify({ error: 'Nur mit Eltern-PIN', pin: true }), { status: 403 });
const okRes = () => new Response('{"ok":true}', { status: 200 });

afterEach(() => { setPinAsker(null); setUnlockedUntil(null); });

describe('Eltern-PIN in der App', () => {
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
    const asker = vi.fn(() => new Promise<boolean>((r) => { resolve = r; }));
    setPinAsker(asker);
    const a = askPin(), b = askPin();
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
});
