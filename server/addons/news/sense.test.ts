import { EventEmitter } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSense } from './sense.ts';

const now = Date.parse('2026-12-16T21:00:00Z');
const dirs: string[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** Ordner wie nach scripts/whisper.sh (leere Dateien reichen) */
function setup(complete = true) {
  const dir = mkdtempSync(join(tmpdir(), 'kompass-sense-'));
  dirs.push(dir);
  mkdirSync(join(dir, 'venv', 'bin'), { recursive: true });
  mkdirSync(join(dir, 'sense'));
  writeFileSync(join(dir, 'venv', 'bin', 'python'), '');
  if (complete) writeFileSync(join(dir, 'sense', 'model.onnx'), '');
  writeFileSync(join(dir, 'sense.py'), '');
  return { dir, script: join(dir, 'sense.py') };
}

/** Falscher Python-Prozess: merkt sich die Aufträge, antwortet, wie der Test es sagt */
function fake() {
  const kids: { asks: { id: number; texts: string[] }[]; out: PassThrough; ev: EventEmitter; kill: ReturnType<typeof vi.fn> }[] = [];
  const run = vi.fn(() => {
    const inp = new PassThrough();
    const out = new PassThrough();
    const ev = new EventEmitter();
    const kill = vi.fn(() => ev.emit('close') || true);
    const kid = { asks: [] as { id: number; texts: string[] }[], out, ev, kill };
    inp.on('data', (b: Buffer) => {
      for (const l of b.toString().split('\n').filter(Boolean)) kid.asks.push(JSON.parse(l) as { id: number; texts: string[] });
    });
    kids.push(kid);
    return {
      stdin: inp,
      stdout: out,
      stderr: new PassThrough(),
      kill,
      on: (e: 'close' | 'error', f: (x?: unknown) => void) => ev.on(e, f),
    };
  });
  return { run, kids };
}
const tick = () => new Promise((r) => setTimeout(r, 5));
/** Antwort: je Text ein Vektor aus seiner Länge */
const answer = (kid: { out: PassThrough }, a: { id: number; texts: string[] }) =>
  kid.out.write(`${JSON.stringify({ id: a.id, vecs: a.texts.map((t) => [t.length, 1]) })}\n`);

describe('Sinn-Vergleich: Helfer auf dem Server', () => {
  it('nicht eingerichtet ⇒ startet nichts, null', async () => {
    const { dir, script } = setup(false);
    const f = fake();
    const s = createSense(dir, script, f.run);
    expect(s.usable(now)).toBe(false);
    expect(await s.vectors(['query: a'], now)).toEqual([null]);
    expect(f.run).not.toHaveBeenCalled();
  });
  it('startet bei Bedarf, ein Auftrag je Zeile; Fingerabdrücke bleiben im Speicher (zweites Mal kein Auftrag)', async () => {
    const { dir, script } = setup();
    const f = fake();
    const s = createSense(dir, script, f.run);
    const got = s.vectors(['query: ab', 'passage: abc', 'query: ab'], now);
    await tick();
    expect(f.run).toHaveBeenCalledWith(join(dir, 'venv', 'bin', 'python'), [script, join(dir, 'sense')]);
    const kid = f.kids[0]!;
    expect(kid.asks.map((a) => a.texts)).toEqual([['query: ab', 'passage: abc']]); // doppelte nur einmal
    kid.out.write('Hinweis einer Bibliothek\n');
    answer(kid, kid.asks[0]!);
    expect(await got).toEqual([
      [9, 1],
      [12, 1],
      [9, 1],
    ]);
    expect(await s.vectors(['passage: abc'], now + 1_000)).toEqual([[12, 1]]);
    expect(kid.asks).toHaveLength(1);
  });
  it('falsche Antwort (Fehler, falsche Anzahl) ⇒ null, beim nächsten Mal neu gefragt', async () => {
    const { dir, script } = setup();
    const f = fake();
    const s = createSense(dir, script, f.run);
    const got = s.vectors(['query: x', 'passage: y'], now);
    await tick();
    const kid = f.kids[0]!;
    kid.out.write(`${JSON.stringify({ id: kid.asks[0]!.id, vecs: [[1, 2]] })}\n`);
    expect(await got).toEqual([null, null]);
    const again = s.vectors(['query: x'], now);
    await tick();
    expect(kid.asks).toHaveLength(2);
    kid.out.write(`${JSON.stringify({ id: kid.asks[1]!.id, error: 'kaputt' })}\n`);
    expect(await again).toEqual([null]);
  });
  it('Absturz ⇒ offene Aufträge null, einmal gemeldet, 10 min Pause (Wortabgleich); ohne Aufträge nach 90 s beendet', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { dir, script } = setup();
    const f = fake();
    const s = createSense(dir, script, f.run);
    const got = s.vectors(['query: x'], now);
    await tick();
    f.kids[0]!.ev.emit('close');
    expect(await got).toEqual([null]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]![0]).toMatch(/Sinn-Vergleich: beendet.*Wortabgleich/);
    expect(s.usable(Date.now())).toBe(false);
    expect(await s.vectors(['query: x'], Date.now())).toEqual([null]);
    expect(f.run).toHaveBeenCalledTimes(1);
    // nach der Pause neu; ohne weitere Aufträge nach 90 s beendet
    const later = Date.now() + 11 * 60_000;
    void s.vectors(['query: y'], later);
    await tick();
    expect(f.run).toHaveBeenCalledTimes(2);
    s.sweep(later + 60_000);
    expect(f.kids[1]!.kill).not.toHaveBeenCalled();
    s.sweep(later + 91_000);
    expect(f.kids[1]!.kill).toHaveBeenCalled();
  });
  it('hängt (läuft, antwortet nicht) ⇒ nach 60 s beendet, gemeldet, 10 min Pause statt dauerhaft „sucht …“', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      const { dir, script } = setup();
      const f = fake();
      const s = createSense(dir, script, f.run);
      const got = s.vectors(['query: x'], Date.now());
      await vi.advanceTimersByTimeAsync(59_000);
      expect(f.kids[0]!.kill).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1_000);
      expect(await got).toEqual([null]);
      expect(f.kids[0]!.kill).toHaveBeenCalled();
      expect(warn.mock.calls[0]![0]).toMatch(/Sinn-Vergleich: antwortet nicht \(60 s\).*Wortabgleich/);
      expect(s.usable(Date.now())).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
  it('arbeitet noch (antwortet auf frühere Aufträge) ⇒ Zeitablauf eines späten Auftrags beendet ihn nicht', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      const { dir, script } = setup();
      const f = fake();
      const s = createSense(dir, script, f.run);
      const texts = Array.from({ length: 40 }, (_, i) => `passage: ${i}`); // zwei Stapel (32 + 8)
      const got = s.vectors(texts, Date.now());
      await vi.advanceTimersByTimeAsync(50_000);
      const kid = f.kids[0]!;
      kid.out.write(`${JSON.stringify({ id: kid.asks[0]!.id, vecs: kid.asks[0]!.texts.map(() => [1]) })}\n`);
      await vi.advanceTimersByTimeAsync(10_000); // zweiter Stapel läuft nach 60 s ab, aber vor 10 s kam noch eine Antwort
      const v = await got;
      expect(v.slice(0, 32).every(Boolean)).toBe(true);
      expect(v.slice(32).every((x) => x === null)).toBe(true);
      expect(kid.kill).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
  it('Fehlerantwort eines Auftrags ⇒ mit Grund im Protokoll, Prozess läuft weiter', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { dir, script } = setup();
    const f = fake();
    const s = createSense(dir, script, f.run);
    const got = s.vectors(['query: x'], now);
    await tick();
    const kid = f.kids[0]!;
    kid.out.write(`${JSON.stringify({ id: kid.asks[0]!.id, error: 'kaputt' })}\n`);
    expect(await got).toEqual([null]);
    expect(warn.mock.calls[0]![0]).toMatch(/Auftrag gescheitert \(kaputt\)/);
    expect(kid.kill).not.toHaveBeenCalled();
  });
});
