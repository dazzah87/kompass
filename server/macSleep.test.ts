// Ruhezustand des Macs: pmset simuliert (läuft nur auf dem Mac), Antwort zwischengespeichert, Fehler ⇒ unbekannt.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const execFile = vi.fn();
vi.mock('node:child_process', () => ({ execFile }));
const platform = process.platform;
const setPlatform = (value: string) => Object.defineProperty(process, 'platform', { value });
const answer = (err: Error | null, out: string) =>
  execFile.mockImplementation((_cmd: string, _args: string[], _opts: object, done: (e: Error | null, out: string) => void) =>
    done(err, out),
  );

beforeEach(() => {
  vi.resetModules();
  execFile.mockReset();
});
afterEach(() => setPlatform(platform));

describe('macSleepMinutes', () => {
  it('nicht auf dem Mac: unbekannt, ohne pmset zu fragen', async () => {
    setPlatform('linux');
    const { macSleepMinutes } = await import('./macSleep.ts');
    expect(await macSleepMinutes()).toBeNull();
    expect(execFile).not.toHaveBeenCalled();
  });
  it('auf dem Mac: liest die Minuten aus pmset und fragt zehn Minuten lang nicht erneut', async () => {
    setPlatform('darwin');
    answer(null, ' sleep                10\n');
    const { macSleepMinutes } = await import('./macSleep.ts');
    expect(await macSleepMinutes(0)).toBe(10);
    expect(await macSleepMinutes(9 * 60_000)).toBe(10);
    expect(execFile).toHaveBeenCalledTimes(1);
    answer(null, ' sleep                0\n');
    expect(await macSleepMinutes(11 * 60_000)).toBe(0);
    expect(execFile).toHaveBeenCalledTimes(2);
  });
  it('pmset schlägt fehl: unbekannt', async () => {
    setPlatform('darwin');
    answer(new Error('nicht gefunden'), '');
    const { macSleepMinutes } = await import('./macSleep.ts');
    expect(await macSleepMinutes(0)).toBeNull();
    expect(await macSleepMinutes(60_000)).toBeNull();
    expect(execFile).toHaveBeenCalledTimes(1); // auch „unbekannt“ wird zehn Minuten gemerkt
    expect(execFile.mock.calls[0]!.slice(0, 2)).toEqual(['/usr/bin/pmset', ['-g']]);
  });
});
