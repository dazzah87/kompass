import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AFFECTS, QUERY_ROOTS } from './queryKeys';

// Alle Quelltexte der App (ohne Tests)
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? files(join(dir, d.name)) : /\.tsx?$/.test(d.name) && !d.name.includes('.test.') ? [join(dir, d.name)] : [],
  );
const source = files('src')
  .map((f) => readFileSync(f, 'utf8'))
  .join('\n');

/** Erstes Wort jedes wörtlich geschriebenen Abfrage-Schlüssels: queryKey: ['x' …], setQueryData(['x' …], const KEY = ['x'] */
const rootsIn = (code: string) =>
  new Set([...code.matchAll(/(?:queryKey:\s*|QueryData\(\s*|\bKEY\s*=\s*)\[\s*'([^']+)'/g)].map((m) => m[1]!));

describe('Abfrage-Schlüssel', () => {
  it('findet Schlüssel in allen Schreibweisen (Gegenprobe für den Suchausdruck)', () => {
    expect([...rootsIn("useQuery({ queryKey: ['a', id] }); qc.setQueryData(['b'], x); const KEY = ['c'];")]).toEqual(['a', 'b', 'c']);
  });

  it('jeder Schlüssel im Code steht in QUERY_ROOTS – sonst lädt Live-Sync ihn nie neu', () => {
    const unknown = [...rootsIn(source)].filter((r) => !(QUERY_ROOTS as readonly string[]).includes(r));
    expect(unknown).toEqual([]);
  });

  it('jeder Eintrag in QUERY_ROOTS wird benutzt (keine Altlasten)', () => {
    const used = rootsIn(source);
    expect(QUERY_ROOTS.filter((r) => !used.has(r))).toEqual([]);
  });

  it('jede Änderung lädt mindestens ihre eigene Liste neu', () => {
    for (const [topic, roots] of Object.entries(AFFECTS)) expect(roots.length, topic).toBeGreaterThan(0);
    expect(AFFECTS.events).toContain('events');
    expect(AFFECTS.todos).toContain('todos');
  });
});
