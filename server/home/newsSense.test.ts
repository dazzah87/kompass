import { describe, expect, it } from 'vitest';
import type { NewsEntry } from '../../shared/news.ts';
import { bySense, senseEither, topicText } from './newsSense.ts';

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
  it('Beitrag bis jetzt: ab ~20 s vor Beginn des Themas, höchstens die letzten 60 s', () => {
    const h = (s: number, text: string) => ({ at: new Date(now - s * 1000).toISOString(), text });
    const heard = [h(100, 'alt'), h(50, 'davor'), h(30, 'Anfang'), h(10, 'Mitte'), h(0, 'jetzt')];
    expect(topicText(heard, now - 25_000, now)).toBe('Anfang Mitte jetzt'); // Thema seit 25 s
    expect(topicText(heard, now - 200_000, now)).toBe('davor Anfang Mitte jetzt'); // langer Beitrag: nur die letzten 60 s
  });
  it('zuletzt Gehörtes oder ganzer Beitrag: ein Treffer zählt, sonst „wait“, sonst das zuletzt Gehörte', async () => {
    const one = (hitOn: string) => async (texts: string[]) =>
      texts.map((t) =>
        t.startsWith('query:') ? (t.includes(hitOn) ? [1, 0] : [0, 0]) : t.includes('Indien') ? [0.95, 0.31] : [0.5, 0.87],
      );
    const both = { jetzt: 'Zölle sinken', beitrag: 'Indien und die EU. Zölle sinken' };
    const viaBlock = await senseEither(both, [pakt, wetter], new Set(), now, one('Indien'));
    expect(viaBlock.pick).toMatchObject({ hit: pakt });
    expect(viaBlock.tries.map((t) => t.kind)).toEqual(['jetzt', 'beitrag']);
    expect((await senseEither(both, [pakt, wetter], new Set(), now, one('nirgends'))).pick).toMatchObject({ hit: null });
    const same = await senseEither({ jetzt: 'Indien', beitrag: 'Indien' }, [pakt], new Set(), now, vecs);
    expect(same.tries).toHaveLength(1); // gleicher Text nur einmal
    const slowBlock = async (t: string[]) => (t[0]!.includes('EU') ? new Promise<never>(() => {}) : one('Indien')(t));
    expect((await senseEither(both, [pakt, wetter], new Set(), now, slowBlock, 10)).pick).toBe('wait');
  });
});
