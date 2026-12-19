// Kein Import-Kreis im Server: Dateien, die sich gegenseitig importieren (auch nur Typen), sind schwer zu
// verstehen und brechen leicht beim Start (eine Seite ist dann noch nicht fertig geladen).
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..');
const walk = (dir: string): string[] =>
  readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(`${dir}/${e.name}`) : e.name.endsWith('.ts') && !e.name.endsWith('.test.ts') ? [`${dir}/${e.name}`] : [],
  );

/** Relative Importe einer Datei (import/export … from, auch `import type`, auch import('…')) innerhalb des Servers */
function serverImports(file: string, src: string): string[] {
  const specs = [
    ...src.matchAll(/^\s*(?:import|export)\b[^;]*?\bfrom\s+'(\.[^']+)'/gms),
    ...src.matchAll(/\bimport\(\s*'(\.[^']+)'\s*\)/g),
  ].map((m) => m[1] ?? '');
  return specs.map((s) => normalize(join(dirname(file), s)).replace(/\\/g, '/')).filter((f) => f.startsWith('server/'));
}

/** Erster gefundener Kreis je Startdatei, z. B. ['a.ts', 'b.ts', 'a.ts'] */
function findCycles(graph: Map<string, string[]>): string[][] {
  const state = new Map<string, 1 | 2>();
  const stack: string[] = [];
  const cycles: string[][] = [];
  const visit = (n: string) => {
    state.set(n, 1);
    stack.push(n);
    for (const t of graph.get(n) ?? []) {
      if (state.get(t) === 1) cycles.push([...stack.slice(stack.indexOf(t)), t]);
      else if (!state.has(t) && graph.has(t)) visit(t);
    }
    stack.pop();
    state.set(n, 2);
  };
  for (const n of graph.keys()) if (!state.has(n)) visit(n);
  return cycles;
}

describe('Server-Importe', () => {
  it('erkennt einen Kreis (Gegenprobe)', () => {
    const g = new Map([
      ['server/a.ts', ['server/b.ts']],
      ['server/b.ts', ['server/a.ts']],
      ['server/c.ts', ['server/a.ts']],
    ]);
    expect(findCycles(g)).toEqual([['server/a.ts', 'server/b.ts', 'server/a.ts']]);
    expect(serverImports('server/elevation.ts', "import type { Env } from './auth.ts';\nexport { x } from '../shared/y.ts';")).toEqual([
      'server/auth.ts',
    ]);
  });

  it('bilden keinen Kreis', () => {
    const graph = new Map(walk('server').map((f) => [f, serverImports(f, readFileSync(join(ROOT, f), 'utf8'))]));
    expect(findCycles(graph).map((c) => c.join(' → '))).toEqual([]);
  });
});
