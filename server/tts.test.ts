// Vorlesen vom Server: Piper ist nachgestellt (kleines Skript), Microsoft ebenso – Reihenfolge, Zwischenspeicher,
// Fehler, Warteschlange, Teilabruf.
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { NEW_LIMIT, resetTtsLimit, setTts } from './routes/tts.ts';
import { getDb } from './store.ts';
import { testApp } from './test-utils.ts';
import { CACHE_MAX, cleanText, createTts, MAX_TEXT, MAX_WAITING, parseRange } from './tts.ts';
import { EDGE_PAUSE_MS, edgeEngine, PIPER_VOICE, piperEngine } from './ttsEngines.ts';

/** Nachgestelltes Piper: schreibt Kopf + gelesenen Text als „WAV“ nach -f; zählt Aufrufe in calls */
function fakePiper(body = 'printf "RIFF%080d" 0 > "$out"; cat >> "$out"') {
  const dir = mkdtempSync(join(tmpdir(), 'kompass-piper-'));
  mkdirSync(join(dir, 'piper')); mkdirSync(join(dir, 'voices'));
  writeFileSync(join(dir, 'voices', `${PIPER_VOICE}.onnx`), 'x');
  const bin = join(dir, 'piper', 'piper');
  writeFileSync(bin, `#!/usr/bin/env bash\necho "$*" >> "${dir}/calls"\nwhile [ $# -gt 0 ]; do [ "$1" = -f ] && out="$2"; shift; done\n${body}\n`);
  chmodSync(bin, 0o755);
  const calls = () => { try { return readFileSync(join(dir, 'calls'), 'utf8').trim().split('\n').length; } catch { return 0; } };
  return { dir, calls, cache: join(dir, 'cache'), engine: (timeoutMs?: number) => piperEngine(dir, timeoutMs) };
}
/** Nachgestellte Microsoft-Stimme: ok ⇒ „MP3“, sonst Fehler */
function fakeEdge(voice = 'de-DE-KatjaNeural') {
  const s = { ok: true, calls: 0, at: 0 };
  const engine = edgeEngine(() => voice, async (_v, text, out) => {
    s.calls++;
    if (!s.ok) throw new Error('Verbindung abgelehnt');
    writeFileSync(out, `ID3${'0'.repeat(80)}${text}`);
  }, () => s.at);
  return { s, engine };
}

describe('Vorlesen vom Server (server/tts.ts)', () => {
  it('spricht einmal, danach aus dem Zwischenspeicher (gleicher Satz mit anderem Leerraum)', async () => {
    const p = fakePiper();
    const tts = createTts({ cacheDir: p.cache, engines: () => [p.engine()] });
    expect(tts.available()).toBe(true);
    const a = await tts.audio('Super  gemacht!');
    const b = await tts.audio(' Super gemacht!\n');
    expect(a).toEqual(b);
    expect(a.type).toBe('audio/wav');
    expect(p.calls()).toBe(1);
    expect(readFileSync(a.file, 'utf8')).toContain('Super gemacht!');
    expect(readdirSync(p.cache).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });
  it('Microsoft zuerst; scheitert es, liest Eva – und Microsoft wird eine Weile nicht mehr gefragt', async () => {
    const p = fakePiper();
    const e = fakeEdge();
    const tts = createTts({ cacheDir: p.cache, engines: () => [e.engine, p.engine()] });
    expect((await tts.audio('Eins')).type).toBe('audio/mpeg');
    e.s.ok = false;
    expect((await tts.audio('Zwei')).type).toBe('audio/wav');
    expect((await tts.audio('Drei')).type).toBe('audio/wav');
    expect(e.s.calls).toBe(2); // bei „Drei“ in der Pause nicht gefragt
    e.s.at += EDGE_PAUSE_MS; e.s.ok = true;
    expect((await tts.audio('Vier')).type).toBe('audio/mpeg');
    expect(p.calls()).toBe(2);
  });
  it('ohne gewählte Microsoft-Stimme nur Eva; andere Stimme ⇒ eigener Eintrag im Zwischenspeicher', async () => {
    expect(edgeEngine(() => '').ready()).toBe(false);
    const p = fakePiper();
    const katja = fakeEdge('de-DE-KatjaNeural');
    const conrad = fakeEdge('de-DE-ConradNeural');
    const dir = p.cache;
    await createTts({ cacheDir: dir, engines: () => [katja.engine] }).audio('Hallo');
    await createTts({ cacheDir: dir, engines: () => [conrad.engine] }).audio('Hallo');
    expect([katja.s.calls, conrad.s.calls]).toEqual([1, 1]);
  });
  it('gleichzeitige gleiche Anfragen ⇒ ein Lauf; nie zwei Piper zugleich', async () => {
    const p = fakePiper('[ -e "$(dirname "$out")/busy" ] && exit 9; touch "$(dirname "$out")/busy"; sleep 0.1; printf "RIFF%080d" 0 > "$out"; rm "$(dirname "$out")/busy"');
    const tts = createTts({ cacheDir: p.cache, engines: () => [p.engine()] });
    await Promise.all([tts.audio('Eins'), tts.audio('Eins'), tts.audio('Zwei')]);
    expect(p.calls()).toBe(2);
  });
  it('ohne Stimme, leerer/zu langer Text, alle scheitern oder hängen ⇒ klarer Fehler, keine Reste', async () => {
    const none = createTts({ cacheDir: join(tmpdir(), 'x'), engines: () => [piperEngine(join(tmpdir(), 'gibt-es-nicht'))] });
    expect(none.available()).toBe(false);
    await expect(none.audio('Hallo')).rejects.toMatchObject({ kind: 'off' });
    const p = fakePiper('echo kaputt >&2; exit 3');
    const e = fakeEdge(); e.s.ok = false;
    const tts = createTts({ cacheDir: p.cache, engines: () => [e.engine, p.engine()] });
    await expect(tts.audio('  ')).rejects.toMatchObject({ kind: 'bad' });
    await expect(tts.audio('x'.repeat(MAX_TEXT + 1))).rejects.toMatchObject({ kind: 'bad' });
    await expect(tts.audio('Hallo')).rejects.toMatchObject({ kind: 'failed', message: expect.stringMatching(/edge: Verbindung abgelehnt · piper: .*kaputt/) });
    const empty = fakePiper('exit 0');
    await expect(createTts({ cacheDir: empty.cache, engines: () => [empty.engine()] }).audio('Hallo')).rejects.toMatchObject({ message: expect.stringContaining('kein Ton') });
    const slow = fakePiper('sleep 5');
    await expect(createTts({ cacheDir: slow.cache, engines: () => [slow.engine(100)] }).audio('Hallo')).rejects.toMatchObject({ kind: 'failed' });
    expect(readdirSync(slow.cache)).toEqual([]);
  });
  it('Piper fehlt als Programm ⇒ Fehler statt Absturz', async () => {
    const p = fakePiper();
    writeFileSync(join(p.dir, 'piper', 'piper'), 'kein Programm');
    chmodSync(join(p.dir, 'piper', 'piper'), 0o644);
    await expect(createTts({ cacheDir: p.cache, engines: () => [p.engine()] }).audio('Hallo')).rejects.toMatchObject({ message: expect.stringContaining('startet nicht') });
  });
  it('zu viele Wartende ⇒ „beschäftigt“', async () => {
    const p = fakePiper('sleep 0.2; printf "RIFF%080d" 0 > "$out"');
    const tts = createTts({ cacheDir: p.cache, engines: () => [p.engine()] });
    const runs = Array.from({ length: MAX_WAITING }, (_, i) => tts.audio(`Satz ${i}`));
    await expect(tts.audio('noch einer')).rejects.toMatchObject({ kind: 'busy' });
    await Promise.all(runs);
  });
  it('Zwischenspeicher bleibt begrenzt (älteste zuerst weg)', async () => {
    const p = fakePiper();
    mkdirSync(p.cache);
    for (let i = 0; i < CACHE_MAX; i++) writeFileSync(join(p.cache, `alt${i}.wav`), 'x');
    writeFileSync(join(p.cache, 'alt.wav.1.tmp'), 'x');
    utimesSync(join(p.cache, 'alt.wav.1.tmp'), new Date(0), new Date(0));
    await createTts({ cacheDir: p.cache, engines: () => [p.engine()] }).audio('Neu');
    expect(readdirSync(p.cache).length).toBe(CACHE_MAX);
  });
  it('Text säubern und Teilabruf lesen', () => {
    expect(cleanText('a\u0007\n b\t')).toBe('a b');
    expect(parseRange(undefined, 100)).toBeNull();
    expect(parseRange('bytes=0-1', 100)).toEqual([0, 1]);
    expect(parseRange('bytes=10-', 100)).toEqual([10, 99]);
    expect(parseRange('bytes=-10', 100)).toEqual([90, 99]);
    expect(parseRange('bytes=0-500', 100)).toEqual([0, 99]);
    for (const bad of ['bytes=100-', 'bytes=5-2', 'bytes=-', 'items=0-1', 'bytes=0-1,4-5']) expect(parseRange(bad, 100)).toBe('bad');
  });
});

describe('GET /api/tts', () => {
  let t: ReturnType<typeof testApp>;
  beforeEach(() => { t = testApp(); setTts(null); resetTtsLimit(); });

  it('nur angemeldet; im Betrieb ohne Piper und ohne Microsoft-Stimme ⇒ 503 und Status „nicht da“', async () => {
    expect((await t.call('GET', '/tts/status')).status).toBe(401);
    const admin = await t.setupAdmin();
    expect(getDb().settings.todos.voice).toBe('eva');
    expect((await t.call('GET', '/tts/status', { cookie: admin })).json).toEqual({ available: false });
    expect((await t.call('GET', '/tts?text=Hallo', { cookie: admin })).status).toBe(503);
  });
  it('Microsoft-Stimme gewählt ⇒ verfügbar', async () => {
    const admin = await t.setupAdmin();
    getDb().settings.todos.voice = 'katja';
    expect((await t.call('GET', '/tts/status', { cookie: admin })).json).toEqual({ available: true });
  });
  it('liefert den Ton, auch stückweise (Safari)', async () => {
    const admin = await t.setupAdmin();
    const p = fakePiper();
    setTts(createTts({ cacheDir: p.cache, engines: () => [p.engine()] }));
    expect((await t.call('GET', '/tts/status', { cookie: admin })).json).toEqual({ available: true });
    const whole = await t.app.request('/api/tts?text=Hallo%20Eva', { headers: { cookie: admin } });
    expect(whole.status).toBe(200);
    expect(whole.headers.get('content-type')).toBe('audio/wav');
    expect(whole.headers.get('accept-ranges')).toBe('bytes');
    const size = (await whole.arrayBuffer()).byteLength;
    const part = await t.app.request('/api/tts?text=Hallo%20Eva', { headers: { cookie: admin, range: 'bytes=0-1' } });
    expect(part.status).toBe(206);
    expect(part.headers.get('content-range')).toBe(`bytes 0-1/${size}`);
    expect(await part.text()).toBe('RI');
    const bad = await t.app.request('/api/tts?text=Hallo%20Eva', { headers: { cookie: admin, range: `bytes=${size}-` } });
    expect(bad.status).toBe(416);
    expect((await t.call('GET', '/tts?text=', { cookie: admin })).status).toBe(400);
    expect(p.calls()).toBe(1);
  });
  it('je Login nur begrenzt viele neue Sätze; fertige gehen immer', async () => {
    const admin = await t.setupAdmin();
    const p = fakePiper();
    setTts(createTts({ cacheDir: p.cache, engines: () => [p.engine()] }));
    for (let i = 0; i < NEW_LIMIT; i++) expect((await t.call('GET', `/tts?text=Satz%20${i}`, { cookie: admin })).status).toBe(200);
    expect((await t.call('GET', '/tts?text=noch%20einer', { cookie: admin })).status).toBe(429);
    expect((await t.call('GET', '/tts?text=Satz%200', { cookie: admin })).status).toBe(200);
  });
  it('alle Stimmen scheitern ⇒ 502 (App liest dann mit der Gerätestimme)', async () => {
    const admin = await t.setupAdmin();
    const p = fakePiper('exit 1');
    setTts(createTts({ cacheDir: p.cache, engines: () => [p.engine()] }));
    expect((await t.call('GET', '/tts?text=Hallo', { cookie: admin })).status).toBe(502);
  });
});
