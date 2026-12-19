// Kern und Zusätze: Zusätze (Musik, Cookidoo, „Kurz gemeldet“, Vorlesen) liegen je Schicht unter addons/<name>/.
// Der Kern greift nur an den hier genannten Stellen hinein, Zusätze untereinander nur wie unten erlaubt. Beide Listen dürfen nur schrumpfen.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..');
const walk = (d: string): string[] =>
  readdirSync(join(ROOT, d)).flatMap((f) =>
    statSync(join(ROOT, d, f)).isDirectory() ? walk(`${d}/${f}`) : /\.tsx?$/.test(f) ? [`${d}/${f}`] : [],
  );
const FILES = ['server', 'shared', 'src'].flatMap(walk).filter((f) => !/\.test\.tsx?$/.test(f));
/** Name des Zusatzes, zu dem die Datei gehört – sonst „core“ */
export const owner = (file: string) => /^(?:server|shared|src)\/addons\/([^/]+)\//.exec(file)?.[1] ?? 'core';

/** Kern-Dateien, die einen Zusatz einbinden dürfen (Start, Routen, Schalter, Kacheln) */
const ENTRY: Record<string, string[]> = {
  'server/index.ts': ['cookidoo', 'music', 'news'],
  'server/routes/index.ts': ['cookidoo', 'music', 'tts'],
  'server/jobs.ts': ['cookidoo'],
  'server/problems.ts': ['cookidoo'],
  'server/schema.ts': ['cookidoo'],
  'server/sealed.ts': ['cookidoo', 'music'],
  'src/Shell.tsx': ['music'],
  'src/components/lazy.tsx': ['music'],
  'src/components/settings/FeaturesSettings.tsx': ['cookidoo', 'music'],
  'src/components/start/MusicTile.tsx': ['music'],
  'src/components/todos/ListsView.tsx': ['cookidoo'],
  'src/components/todos/KidDay.tsx': ['tts'],
  'src/components/todos/KidGoal.tsx': ['tts'],
  'src/components/todos/KidRank.tsx': ['tts'],
  'src/components/todos/RankMap.tsx': ['tts'],
  'src/components/todos/RewardShop.tsx': ['tts'],
};
/** Zusätze untereinander: „Kurz gemeldet“ hört einen Radiosender und erscheint im Bereich Musik */
const BETWEEN = ['music -> news', 'news -> music'];

/** Alle Stellen, an denen eine Datei in einen fremden Zusatz greift */
export function crossings(files: string[], read: (f: string) => string): { from: string; to: string; file: string }[] {
  const known = new Set(files);
  return files.flatMap((file) =>
    [...read(file).matchAll(/(?:from|import\()\s*'(\.[^']+)'/g)].flatMap((m) => {
      const base = relative(ROOT, resolve(ROOT, dirname(file), m[1]!));
      const target = ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map((e) => base + e).find((f) => known.has(f));
      const [from, to] = [owner(file), owner(target ?? file)];
      return to !== 'core' && to !== from ? [{ from, to, file }] : [];
    }),
  );
}

describe('Kern und Zusätze', () => {
  const found = crossings(FILES, (f) => readFileSync(join(ROOT, f), 'utf8'));
  it('der Kern bindet Zusätze nur an den genannten Stellen ein', () => {
    const wrong = found.filter((c) => c.from === 'core' && !ENTRY[c.file]?.includes(c.to)).map((c) => `${c.file} → ${c.to}`);
    expect([...new Set(wrong)]).toEqual([]);
  });
  it('Zusätze greifen nur wie erlaubt ineinander', () => {
    const wrong = found.filter((c) => c.from !== 'core' && !BETWEEN.includes(`${c.from} -> ${c.to}`)).map((c) => `${c.file} → ${c.to}`);
    expect([...new Set(wrong)]).toEqual([]);
  });
  it('die Listen enthalten nichts Überflüssiges', () => {
    const used = new Set(found.map((c) => (c.from === 'core' ? `${c.file}:${c.to}` : `${c.from} -> ${c.to}`)));
    const stale = [...Object.entries(ENTRY).flatMap(([f, as]) => as.map((a) => `${f}:${a}`)), ...BETWEEN].filter((k) => !used.has(k));
    expect(stale).toEqual([]);
  });
  it('Gegenprobe: ein neuer Griff in einen Zusatz fällt auf', () => {
    const files = ['src/components/Sidebar.tsx', 'src/addons/music/lib/radio.ts'];
    const hits = crossings(files, (f) => (f.endsWith('Sidebar.tsx') ? "import { play } from '../addons/music/lib/radio';" : ''));
    expect(hits).toEqual([{ from: 'core', to: 'music', file: 'src/components/Sidebar.tsx' }]);
  });
});
