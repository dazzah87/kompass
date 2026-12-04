// Schutz gegen veraltete oder erfundene Angaben: Doku, Karte in CLAUDE.md und .env.example
// muessen zum echten Code passen. Schlaegt fehl, sobald eine Datei, Route oder Variable nur behauptet wird.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { testApp } from './test-utils';

const ROOT = join(import.meta.dirname, '..');
const read = (f: string) => readFileSync(join(ROOT, f), 'utf8');
const DOCS = ['CLAUDE.md', 'README.md', ...readdirSync(join(ROOT, 'docs')).filter((f) => f.endsWith('.md')).map((f) => `docs/${f}`)];
const walk = (dir: string): string[] => readdirSync(join(ROOT, dir), { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : e.name.endsWith('.ts') || e.name.endsWith('.tsx') ? [`${dir}/${e.name}`] : []));
const CODE = ['server', 'shared', 'src'].flatMap(walk).filter((f) => !f.endsWith('.test.ts'));

/** `src/lib/{date,layout}.ts` -> beide Dateien; `server/sync/*` -> Ordner */
function expand(p: string): string[] {
  const m = p.match(/^(.*)\{([^}]+)\}(.*)$/);
  if (m) return (m[2] ?? '').split(',').flatMap((x) => expand(`${m[1] ?? ''}${x}${m[3] ?? ''}`));
  return [p.replace(/\/?\*.*$/, '').replace(/\/$/, '')];
}

describe('Doku verweist nur auf echte Dateien', () => {
  for (const doc of DOCS) {
    it(doc, () => {
      const paths = [...read(doc).matchAll(/`((?:src|server|shared|docs|scripts|\.github|\.claude)\/[^`\s<>()]*)`/g)].map((m) => m[1] ?? '');
      const missing = paths.flatMap(expand).filter((p) => !existsSync(join(ROOT, p)));
      expect(missing, `${doc} nennt Dateien, die es nicht gibt`).toEqual([]);
    });
  }
});

describe('docs/API.md passt zu den Routen', () => {
  it('jede Server-Route ist dokumentiert', () => {
    const api = read('docs/API.md');
    const routes = testApp().app.routes.filter((r) => r.method !== 'ALL' && r.path.startsWith('/api/'));
    // Statischer Anfang der Route, z. B. /api/sync/accounts/:id/refresh -> /sync/accounts
    const prefixes = [...new Set(routes.map((r) => r.path.slice(4).split('/:')[0] ?? ''))];
    const missing = prefixes.filter((p) => p !== '' && !api.includes(p));
    expect(missing, 'In docs/API.md fehlen').toEqual([]);
  });
});

describe('.env.example passt zum Code', () => {
  const example = [...read('.env.example').matchAll(/^#?\s*([A-Z][A-Z0-9_]+)=/gm)].map((m) => m[1] ?? '');
  const code = CODE.map(read).join('\n');
  it('jede gelesene Variable ist in .env.example erklärt', () => {
    const used = [...new Set([...code.matchAll(/process\.env\.([A-Z][A-Z0-9_]*)/g)].map((m) => m[1] ?? ''))].filter((v) => v !== 'NODE_ENV');
    expect(used.filter((v) => !example.includes(v))).toEqual([]);
  });
  it('jede Variable in .env.example wird auch benutzt', () => {
    expect(example.filter((v) => !code.includes(v) && !code.includes(v.replace(/^[A-Z]+_/, '_')))).toEqual([]);
  });
});
