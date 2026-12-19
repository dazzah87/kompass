import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMitschrift } from './mitschrift.ts';

const dirs: string[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), 'kompass-mitschrift-'));
  dirs.push(d);
  return join(d, 'm');
};
const line = (at: string) => ({ t: 'news' as const, at, items: [] });

describe('Mitschrift zum Nachschärfen', () => {
  it('je Tag eine Datei mit JSON-Zeilen; Abholen: die letzten Tage, älteste zuerst; noch nichts ⇒ leer', async () => {
    const dir = tmp();
    const m = createMitschrift(dir);
    expect(await m.read()).toBe('');
    await m.write(line('a'), Date.parse('2026-12-15T10:00:00Z'));
    await m.write(line('b'), Date.parse('2026-12-16T10:00:00Z'));
    await m.write(line('c'), Date.parse('2026-12-16T22:30:00Z')); // 23:30 in Berlin, noch derselbe Tag
    expect(readdirSync(dir).sort()).toEqual(['mitschrift-2026-12-15.jsonl', 'mitschrift-2026-12-16.jsonl']);
    expect(readFileSync(join(dir, 'mitschrift-2026-12-16.jsonl'), 'utf8')).toBe(
      `${JSON.stringify(line('b'))}\n${JSON.stringify(line('c'))}\n`,
    );
    expect(
      (await m.read())
        .split('\n')
        .filter(Boolean)
        .map((l) => (JSON.parse(l) as { at: string }).at),
    ).toEqual(['a', 'b', 'c']);
    expect((await m.read(1)).split('\n').filter(Boolean)).toHaveLength(2);
  });
  it('Dateien älter als 7 Tage fallen weg, fremde Dateien bleiben; Schreibfehler nur gemeldet, nie geworfen', async () => {
    const dir = tmp();
    mkdirSync(dir);
    writeFileSync(join(dir, 'mitschrift-2026-12-01.jsonl'), 'alt\n');
    writeFileSync(join(dir, 'mitschrift-2026-12-10.jsonl'), 'noch da\n');
    writeFileSync(join(dir, 'anderes.txt'), 'x');
    await createMitschrift(dir).write(line('neu'), Date.parse('2026-12-16T10:00:00Z'));
    expect(readdirSync(dir).sort()).toEqual(['anderes.txt', 'mitschrift-2026-12-10.jsonl', 'mitschrift-2026-12-16.jsonl']);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const blocked = join(dir, 'anderes.txt', 'unter'); // unter einer Datei lässt sich kein Ordner anlegen
    await expect(createMitschrift(blocked).write(line('x'))).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
