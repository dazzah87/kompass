import { describe, expect, it } from 'vitest';
import type { NewsEntry } from '../../shared/news.ts';
import { bySense } from './newsSense.ts';

const now = Date.parse('2026-12-16T21:00:00Z');
const e = (title: string, at: string | null = null): NewsEntry => ({ title, text: null, at, source: 'tagesschau' });
const pakt = e('EU und Indien einigen sich auf Handelspakt');
const wetter = e('Wetter: Wolken und Regen');
/** Fingerabdrücke: Anfrage passt zum Handelspakt */
const vecs = async (texts: string[]) =>
  texts.map((t) => (t.startsWith('query:') ? [1, 0] : t.includes('Indien') ? [0.95, 0.31] : [0.5, 0.87]));

describe('Kurz gemeldet: Zuordnung nach dem Sinn', () => {
  it('beste Meldung mit Vorsprung; schon vergebene, doppelte und über 48 h alte fallen vorher weg', async () => {
    const got = await bySense('Freihandelszone mit Indien', [wetter, pakt, { ...pakt, source: 'rbb24' }], new Set(), now, vecs);
    expect(got).toMatchObject({ hit: pakt, best: { title: pakt.title } });
    expect(got !== 'wait' && got?.top).toEqual([
      { title: pakt.title, score: 0.95 },
      { title: wetter.title, score: 0.5 },
    ]);
    const asked: string[][] = [];
    const spy = async (t: string[]) => (asked.push(t), vecs(t));
    const old = e('EU und Indien: Gespräche', '2026-12-10T12:00:00Z');
    expect(await bySense('Indien', [pakt, old, wetter], new Set(['euundindieneinigensichaufhandelspakt']), now, spy)).toMatchObject({
      hit: null,
    });
    expect(asked[0]).toEqual(['query: Indien', 'passage: Wetter: Wolken und Regen']);
  });
  it('rechnet zu lange ⇒ „wait“; Modell gestört ⇒ null (Wortabgleich); keine Meldungen ⇒ nichts', async () => {
    const slow = () => new Promise<(number[] | null)[]>(() => {});
    expect(await bySense('Indien', [pakt], new Set(), now, slow, 10)).toBe('wait');
    expect(await bySense('Indien', [pakt], new Set(), now, async (t) => t.map(() => null))).toBeNull();
    expect(await bySense('Indien', [], new Set(), now, vecs)).toEqual({ hit: null, best: null, top: [] });
  });
});
