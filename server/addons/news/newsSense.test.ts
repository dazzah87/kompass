import { describe, expect, it } from 'vitest';
import type { NewsEntry } from '../../../shared/addons/news/news.ts';
import { bySense, senseEither, topicText } from './newsSense.ts';

const now = Date.parse('2026-12-16T21:00:00Z');
const e = (title: string, at: string | null = null): NewsEntry => ({ title, text: null, at, source: 'tagesschau' });
const pakt = e('EU und Indien einigen sich auf Handelspakt');
const wetter = e('Wetter: Wolken und Regen');
/** Fingerabdrücke: Anfrage passt zum Handelspakt */
const vecs = async (texts: string[]) =>
  texts.map((t) => (t.startsWith('query:') ? [1, 0] : t.includes('Indien') ? [0.95, 0.31] : [0.5, 0.87]));

describe('Kurz gemeldet: Zuordnung nach dem Sinn', () => {
  it('beste Meldung mit Vorsprung; doppelte und über 48 h alte fallen vorher weg, schon gezeigte bleiben im Vergleich', async () => {
    const got = await bySense('Freihandelszone mit Indien', [wetter, pakt, { ...pakt, source: 'rbb24' }], [], now, vecs);
    expect(got).toMatchObject({ hit: pakt, best: { title: pakt.title } });
    expect(got !== 'wait' && got?.top).toEqual([
      { title: pakt.title, score: 0.95 },
      { title: wetter.title, score: 0.5 },
    ]);
    const asked: string[][] = [];
    const spy = async (t: string[]) => (asked.push(t), vecs(t));
    const old = e('EU und Indien: Gespräche', '2026-12-10T12:00:00Z');
    expect(await bySense('Indien', [old, wetter], [pakt], now, spy)).toMatchObject({ hit: null, best: { title: pakt.title } });
    expect(asked[0]).toEqual(['query: Indien', 'passage: Wetter: Wolken und Regen', `passage: ${pakt.title}`]);
  });
  it('dieselbe Geschichte schon gezeigt (andere Meldung) ⇒ kein Treffer; Wetterbericht nie', async () => {
    const pakt2 = e('Handelspakt mit Indien unterzeichnet');
    const zoll = e('Zölle auf Stahl steigen');
    const v = (t: string) => {
      if (t.startsWith('query:')) return t.includes('Regen') ? [0, 0, 1] : [1, 0, 0];
      if (t.includes('unterzeichnet')) return [0.97, 0.24, 0];
      if (t.includes('Indien')) return [0.95, 0.31, 0];
      if (t.includes('Wetter')) return [0, 0.2, 0.98];
      return [0.2, 0.98, 0];
    };
    const vs = async (texts: string[]) => texts.map(v);
    expect(await bySense('Indien', [pakt2, zoll], [], now, vs)).toMatchObject({ hit: pakt2 });
    expect(await bySense('Indien', [pakt2, zoll], [pakt], now, vs)).toMatchObject({ hit: null, best: { title: pakt2.title } });
    expect(await bySense('Indien', [pakt2, zoll], [zoll], now, vs)).toMatchObject({ hit: pakt2 }); // andere Geschichte gezeigt
    expect(await bySense('Regen', [pakt2, wetter, zoll], [], now, vs)).toMatchObject({ hit: null, best: { title: wetter.title } });
  });
  it('gerade lief der Wetterbericht ⇒ kein Treffer, auch wenn eine Meldung passt; Wetter weiter vorn im Beitrag stört nicht', async () => {
    const heard = 'Das Wetter in Berlin und Brandenburg, Temperaturen im Moment zwischen 1 und 5 Grad, höchstens 6 Grad.';
    expect(await bySense(heard, [wetter, pakt], [], now, vecs)).toMatchObject({ hit: null, best: { title: pakt.title } });
    const later = `Morgen bis 3 Grad. ${'Die EU und Indien haben sich auf eine Freihandelszone geeinigt. '.repeat(5)}`;
    expect(await bySense(later, [wetter, pakt], [], now, vecs)).toMatchObject({ hit: pakt });
  });
  it('rechnet zu lange ⇒ „wait“; Modell gestört ⇒ null (Wortabgleich); keine Meldungen ⇒ nichts', async () => {
    const slow = () => new Promise<(number[] | null)[]>(() => {});
    expect(await bySense('Indien', [pakt], [], now, slow, 10)).toBe('wait');
    expect(await bySense('Indien', [pakt], [], now, async (t) => t.map(() => null))).toBeNull();
    expect(await bySense('Indien', [], [], now, vecs)).toEqual({ hit: null, best: null, top: [] });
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
    const viaBlock = await senseEither(both, [pakt, wetter], [], now, one('Indien'));
    expect(viaBlock.pick).toMatchObject({ hit: pakt });
    expect(viaBlock.tries.map((t) => t.kind)).toEqual(['jetzt', 'beitrag']);
    expect((await senseEither(both, [pakt, wetter], [], now, one('nirgends'))).pick).toMatchObject({ hit: null });
    const same = await senseEither({ jetzt: 'Indien', beitrag: 'Indien' }, [pakt], [], now, vecs);
    expect(same.tries).toHaveLength(1); // gleicher Text nur einmal
    const slowBlock = async (t: string[]) => (t[0]!.includes('EU') ? new Promise<never>(() => {}) : one('Indien')(t));
    expect((await senseEither(both, [pakt, wetter], [], now, slowBlock, 10)).pick).toBe('wait');
  });
});
