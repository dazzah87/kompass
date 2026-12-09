// Symbole in festen Größen (docs/GUIDELINES.md): 12 (neben kleinem Text), 14, 16, 20, 24, 28 – große Anzeigen 56/64.
// Avatare haben eigene Größen und zählen nicht.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = new URL('../', import.meta.url).pathname;
const tsx = (readdirSync(root, { recursive: true }) as string[]).filter((f) => f.endsWith('.tsx'));
const ALLOWED = new Set([12, 14, 16, 20, 24, 28, 56, 64]);

describe('Symbolgrößen', () => {
  it('nur die festen Stufen', () => {
    const off = tsx.flatMap((f) => {
      const src = readFileSync(join(root, f), 'utf8');
      return [...src.matchAll(/<([\w.]+)\b[^<>]*?\bsize=\{(\d+)\}/g)]
        .filter((m) => m[1] !== 'Avatar' && !ALLOWED.has(Number(m[2])))
        .map((m) => `${f}: <${m[1]} size={${m[2]}}>`);
    });
    expect(off).toEqual([]);
  });
  it('erkennt abweichende Größen (Gegenprobe)', () => {
    const m = [...'<Check size={13} />'.matchAll(/<([\w.]+)\b[^<>]*?\bsize=\{(\d+)\}/g)][0];
    expect(m?.[1]).toBe('Check');
    expect(ALLOWED.has(Number(m?.[2]))).toBe(false);
  });
});
