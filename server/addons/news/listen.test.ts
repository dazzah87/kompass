import { EventEmitter } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stationById } from '../../../shared/addons/music/home.ts';
import { createListener } from './listen.ts';

const info = stationById('info')!;
const now = Date.parse('2026-12-15T08:00:00Z');
const dirs: string[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** Ordner wie nach scripts/whisper.sh (leere Dateien reichen) */
function setup(complete = true) {
  const dir = mkdtempSync(join(tmpdir(), 'kompass-listen-'));
  dirs.push(dir);
  mkdirSync(join(dir, 'venv', 'bin'), { recursive: true });
  mkdirSync(join(dir, 'model'));
  writeFileSync(join(dir, 'venv', 'bin', 'python'), '');
  if (complete) writeFileSync(join(dir, 'model', 'model.bin'), '');
  writeFileSync(join(dir, 'listen.py'), '');
  return { dir, script: join(dir, 'listen.py') };
}

/** Falscher Python-Prozess: schreibt, was der Test vorgibt */
function fake() {
  const kids: { inp: PassThrough; out: PassThrough; err: PassThrough; kill: ReturnType<typeof vi.fn>; ev: EventEmitter; args: string[] }[] =
    [];
  const run = vi.fn((_bin: string, args: string[]) => {
    const inp = new PassThrough();
    const out = new PassThrough();
    const err = new PassThrough();
    const ev = new EventEmitter();
    const kill = vi.fn(() => ev.emit('close') || true);
    kids.push({ inp, out, err, kill, ev, args });
    return { stdin: inp, stdout: out, stderr: err, kill, on: (e: 'close' | 'error', f: (x?: unknown) => void) => ev.on(e, f) };
  });
  return { run, kids };
}
const tick = () => new Promise((r) => setImmediate(r));
const line = (at: number, text: string) => `${JSON.stringify({ at: new Date(at).toISOString(), text })}\n`;

describe('Mithören', () => {
  it('nicht eingerichtet ⇒ startet nichts, nicht live', () => {
    const { dir, script } = setup(false);
    const f = fake();
    expect(createListener(dir, script, f.run).hearing(info, now)).toEqual({ live: false, state: 'off', text: null, heard: [] });
    expect(f.run).not.toHaveBeenCalled();
  });
  it('startet beim ersten Abruf mit Modell und Stream, liefert das neueste Stück; Müll-Zeilen zählen nicht', async () => {
    const { dir, script } = setup();
    const f = fake();
    const l = createListener(dir, script, f.run);
    expect(l.hearing(info, now).state).toBe('start');
    expect(f.kids[0]!.args).toEqual([script, join(dir, 'model'), info.stream]);
    f.kids[0]!.out.write('Warnung: irgendwas\n{"at": 5}\n' + line(now + 5_000, 'Erstes Stück.') + line(now + 40_000, 'Zweites Stück.'));
    await tick();
    expect(l.hearing(info, now + 41_000)).toMatchObject({ live: true, state: 'live', text: 'Zweites Stück.' }); // 35 s auseinander: nur das neueste
    expect(l.hearing(info, now + 41_000).heard.map((h) => h.text)).toEqual(['Erstes Stück.', 'Zweites Stück.']); // alle der letzten 3 min
    f.kids[0]!.out.write(line(now + 50_000, 'Drittes Stück.'));
    await tick();
    expect(l.hearing(info, now + 51_000).text).toBe('Zweites Stück. Drittes Stück.'); // die letzten ~20 s zusammen
    expect(l.hearing(info, now + 51_000 + 80_000).live).toBe(false); // nichts Neues ⇒ nicht mehr live
    expect(f.run).toHaveBeenCalledTimes(1);
  });
  it('Spickzettel: als Zeile an den Lauf, nur wenn er sich ändert, ohne Zeilenumbrüche', async () => {
    const { dir, script } = setup();
    const f = fake();
    const l = createListener(dir, script, f.run);
    const got: string[] = [];
    l.hearing(info, now, 'Schwesig, Dobrindt');
    f.kids[0]!.inp.on('data', (b: Buffer) => got.push(b.toString()));
    l.hearing(info, now + 5_000, 'Schwesig, Dobrindt');
    l.hearing(info, now + 10_000, 'Merz\nAfD');
    await tick();
    expect(got.join('')).toBe('Schwesig, Dobrindt\nMerz AfD\n'); // der gleiche Zettel nicht doppelt
  });
  it('niemand fragt ⇒ nach 90 s beendet; Absturz ⇒ später neuer Versuch, Meldung höchstens einmal je Stunde', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { dir, script } = setup();
    const f = fake();
    const l = createListener(dir, script, f.run);
    l.hearing(info, now);
    l.sweep(now + 91_000);
    expect(f.kids[0]!.kill).toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled(); // absichtlich beendet
    l.hearing(info, now + 100_000);
    expect(f.run).toHaveBeenCalledTimes(2);
    f.kids[1]!.err.write('Stream: Verbindung verloren\n');
    await tick();
    f.kids[1]!.ev.emit('close');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]![0])).toContain('Verbindung verloren');
    l.hearing(info, now + 110_000);
    expect(f.run).toHaveBeenCalledTimes(2); // wartet erst
    l.hearing(info, now + 200_000);
    expect(f.run).toHaveBeenCalledTimes(3);
    f.kids[2]!.ev.emit('close');
    expect(warn).toHaveBeenCalledTimes(1);
  });
  it('hängt (nichts gehört) oder startet nicht ⇒ beendet bzw. abgefangen, später neu – der Server läuft weiter', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { dir, script } = setup();
    const f = fake();
    const l = createListener(dir, script, f.run);
    for (let t = 0; t <= 180_000; t += 15_000) l.hearing(info, now + t);
    expect(f.kids[0]!.kill).not.toHaveBeenCalled();
    l.hearing(info, now + 195_000);
    expect(f.kids[0]!.kill).toHaveBeenCalled();
    l.hearing(info, now + 230_000);
    expect(f.run).toHaveBeenCalledTimes(2);
    f.kids[1]!.ev.emit('error', new Error('spawn EACCES'));
    expect(l.hearing(info, now + 240_000)).toMatchObject({ live: false, state: 'pause' });
    expect(f.run).toHaveBeenCalledTimes(2); // wartet (2 min)
    l.hearing(info, now + 400_000);
    expect(f.run).toHaveBeenCalledTimes(3);
  });
  it('hängt der Lauf beim Beenden ⇒ nach 5 s hart beendet; schon beendet ⇒ nicht', () => {
    vi.useFakeTimers();
    try {
      const { dir, script } = setup();
      const f = fake();
      const l = createListener(dir, script, f.run);
      l.hearing(info, now);
      f.kids[0]!.kill.mockImplementation(() => true); // reagiert nicht
      l.stop();
      vi.advanceTimersByTime(5_000);
      expect(f.kids[0]!.kill).toHaveBeenLastCalledWith('SIGKILL');
      l.hearing(info, now + 1_000);
      l.stop(); // beendet sich brav (close)
      vi.advanceTimersByTime(5_000);
      expect(f.kids[1]!.kill).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
  it('Spickzettel: schlägt das Schreiben fehl, geht er beim nächsten Abruf noch einmal raus', async () => {
    const { dir, script } = setup();
    const f = fake();
    const l = createListener(dir, script, f.run);
    l.hearing(info, now, 'Merz, Schwesig');
    const inp = f.kids[0]!.inp;
    const write = vi.spyOn(inp, 'write').mockImplementationOnce(((_c: unknown, cb?: (e?: Error) => void) => {
      cb?.(new Error('EPIPE'));
      return false;
    }) as never);
    l.hearing(info, now + 5_000, 'Merz, Schwesig, Dobrindt');
    l.hearing(info, now + 10_000, 'Merz, Schwesig, Dobrindt');
    await tick();
    expect(write).toHaveBeenCalledTimes(2);
    expect(write.mock.calls[1]![0]).toBe('Merz, Schwesig, Dobrindt\n');
  });
});
