// Nichts Totes liegen lassen: Exporte, die keine andere Datei nennt, Stil-Namen und Design-Werte ohne Verwendung, API-Aufrufe ohne Aufrufer.
// Verglichen werden nur Namen (kein Paket nötig): Was hier auffällt, ist sicher ungenutzt; ein häufiger Name kann durchrutschen.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type Files = Record<string, string>;
const files: Files = Object.fromEntries(
  execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'src', 'server', 'shared', 'scripts', 'e2e', 'public'], {
    encoding: 'utf8',
  })
    .split('\n')
    .filter((f) => /\.(tsx?|js|css)$/.test(f))
    .flatMap((f) => {
      try {
        return [[f, readFileSync(f, 'utf8')]];
      } catch {
        return []; // gelöscht, aber noch nicht eingecheckt
      }
    }),
);
const pick = (re: RegExp, not = /^$/): Files => Object.fromEntries(Object.entries(files).filter(([f]) => re.test(f) && !not.test(f)));
const TEST = /\.test\.tsx?$|^e2e\//;
const words = (s: string) => new Set(s.match(/[\w$]+/g));

/** Exporte, deren Name in keiner anderen Datei steht (dann genügt es ohne `export` – oder es kann ganz weg) */
function unusedExports(all: Files): string[] {
  const seen = Object.entries(all).map(([f, s]) => [f, words(s)] as const);
  return Object.entries(all).flatMap(([file, s]) =>
    [...s.matchAll(/^export (?:async )?(?:const|let|function|class|interface|type) ([\w$]+)/gm)]
      .map((m) => m[1]!)
      .filter((name) => !seen.some(([f, w]) => f !== file && w.has(name)))
      .map((name) => `${file}: ${name}`),
  );
}

/** Klassen aus Stilvorlagen, die im Code nicht vorkommen – auch nicht zusammengesetzt (`sky-${…}`) */
function unusedClasses(css: string, code: string): string[] {
  const used = new Set(code.match(/[\w-]+/g));
  const prefixes = [...code.matchAll(/([a-z][\w-]*-)\$\{/g)].map((m) => m[1]!);
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{};]+)\{/g);
  const names = new Set([...rules].flatMap((r) => [...r[1]!.matchAll(/\.([a-z][\w-]*)/g)].map((m) => m[1]!)));
  return [...names].filter((n) => !used.has(n) && !n.startsWith('lucide-') && !prefixes.some((p) => n.startsWith(p))).sort();
}

/** Design-Werte (`--x: …`), die niemand liest */
function unusedVars(css: string, code: string): string[] {
  const set = new Set([...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]!));
  const read = new Set([...css.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]!));
  const inCode = new Set(code.match(/--[\w-]+/g));
  return [...set].filter((v) => !read.has(v) && !inCode.has(v)).sort();
}

/** Aufrufe der API-Objekte (`  name: …`), die in der App niemand nutzt */
const unusedCalls = (api: string, code: string): string[] =>
  [...api.matchAll(/^ {2}(\w+): /gm)].map((m) => m[1]!).filter((n) => !new RegExp(`\\.${n}\\b`).test(code));

const text = (f: Files) => Object.values(f).join('\n');
const css = text(pick(/^src\/.*\.css$/));
const code = text(pick(/^(src|shared|public)\/.*\.(tsx?|js)$/, TEST));
const API = /^src\/(api|apiFamily|addons\/\w+\/api\w+)\.ts$/;

describe('Nichts Ungenutztes', () => {
  it('findet die Dateien', () => expect(Object.keys(files).length).toBeGreaterThan(500));
  it('jeder Export wird woanders gebraucht', () => expect(unusedExports(pick(/\.tsx?$/))).toEqual([]));
  it('jede Klasse in den Stilvorlagen kommt in der App vor', () => expect(unusedClasses(css, code)).toEqual([]));
  it('jeder Design-Wert wird benutzt', () => expect(unusedVars(css, code)).toEqual([]));
  it('jeder API-Aufruf hat einen Aufrufer', () => {
    const app = text(pick(/^src\/.*\.tsx?$/, new RegExp(`${TEST.source}|${API.source}`)));
    expect(Object.values(pick(API)).flatMap((s) => unusedCalls(s, app))).toEqual([]);
  });
  it('Gegenprobe: Totes fällt auf, Benutztes und Zusammengesetztes nicht', () => {
    expect(unusedExports({ 'a.ts': 'export const alt = 1;\nexport const neu = 2;', 'b.ts': "import { neu } from './a';" })).toEqual([
      'a.ts: alt',
    ]);
    expect(unusedClasses('.alt { } .neu, .sky-dusk { } /* .weg { } */', '<i className={`neu sky-${tone}`} />')).toEqual(['alt']);
    expect(unusedVars('a { --alt: 1; --neu: 2; --js: 3; top: var(--neu); }', "el.style.getPropertyValue('--js')")).toEqual(['--alt']);
    expect(unusedCalls('  alt: () => 1,\n  neu: () => 2,', 'api.neu()')).toEqual(['alt']);
  });
});
