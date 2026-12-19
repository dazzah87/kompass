// Quelltext-Hygiene: keine unsichtbaren Steuer- oder Schreibrichtungszeichen ("Trojan Source"),
// die Code anders aussehen lassen, als er ausgefuehrt wird. In Strings/Regex immer als \uXXXX schreiben.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOTS = ['src', 'server', 'shared', 'e2e', 'scripts', 'docs', '.github'];
const FILES = ['CLAUDE.md', 'README.md', 'CHANGELOG.md', 'CONTRIBUTING.md', 'SECURITY.md', 'index.html', 'package.json'];
const TEXT = /\.(ts|tsx|js|css|md|json|yml|yaml|sh|html)$/;
// eslint-disable-next-line no-control-regex
const INVISIBLE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/;

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : TEXT.test(p) ? [p] : [];
  });
}

describe('Quelltext', () => {
  it('enthält keine unsichtbaren Steuer- oder Schreibrichtungszeichen', () => {
    const files = [...ROOTS.flatMap(walk), ...FILES];
    expect(files.length).toBeGreaterThan(100);
    const hits = files.filter((f) => INVISIBLE.test(readFileSync(f, 'utf8')));
    expect(hits).toEqual([]);
  });

  it('keine Bau- oder Zwischenstände im Projekt (gehören in .gitignore)', () => {
    let tracked: string[];
    try {
      tracked = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n');
    } catch {
      return;
    } // ohne git nichts zu prüfen
    const junk =
      /(^|\/)(dist|dev-dist|coverage|node_modules|test-results|playwright-report)\/|\.tsbuildinfo$|\.log$|(^|\/)\.DS_Store$|^\.env$|^data\/(?!\.gitkeep$)/;
    expect(tracked.filter((f) => junk.test(f))).toEqual([]);
  });

  it('Hinweistexte unter Einstellungen beginnen groß (Satzanfang)', () => {
    // hint="eigene Liste …" ⇒ falsch; auch in Bedingungen: hint={x ? 'aus' : …}
    const LOWER = /hint=(?:"[a-zäöü]|\{[^}\n]*[?:] ['`][a-zäöü])/;
    const hits = walk('src')
      .filter((f) => f.endsWith('.tsx'))
      .flatMap((f) =>
        readFileSync(f, 'utf8')
          .split('\n')
          .flatMap((line, i) => (LOWER.test(line) ? [`${f}:${i + 1}`] : [])),
      );
    expect(hits).toEqual([]);
  });
});
