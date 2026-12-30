import { describe, expect, it } from 'vitest';
import { bestSense, heardWeather, passageText, queryText, senseFits, senseNote } from './sense';

/** Vektor der Länge 1 aus Rohwerten */
const v = (...x: number[]) => {
  const n = Math.hypot(...x);
  return x.map((y) => y / n);
};

describe('Kurz gemeldet: Sinn-Vergleich', () => {
  it('Texte mit den Vorsilben des Modells, Meldung mit Kurztext', () => {
    expect(queryText('EU und Indien')).toBe('query: EU und Indien');
    expect(passageText({ title: 'Handelspakt', text: 'Zölle sinken.', at: null, source: 'tagesschau' })).toBe(
      'passage: Handelspakt. Zölle sinken.',
    );
    expect(passageText({ title: 'Handelspakt', text: null, at: null, source: 'tagesschau' })).toBe('passage: Handelspakt');
  });
  it('klarer Vorsprung ⇒ Treffer; alle dicht beisammen (Reportage ohne Meldung) ⇒ keiner', () => {
    const q = v(1, 0.3, 0);
    const best = bestSense(q, [v(0, 1, 0), v(1, 0.25, 0), v(0.2, 1, 0.3)]);
    expect(best).toMatchObject({ i: 1 });
    expect(senseFits(best)).toBe(true);
    const close = bestSense(v(1, 0, 0), [v(1, 0.5, 0), v(1, 0, 0.52), v(0, 1, 0)]); // zwei verschiedene Themen, gleich ähnlich
    expect(close!.lead).toBeLessThan(0.04);
    expect(senseFits(close)).toBe(false);
  });
  it('zwei Meldungen zum selben Thema nehmen sich den Vorsprung nicht weg', () => {
    const q = v(1, 0.3, 0);
    const twin = [v(1, 0.25, 0), v(1, 0.26, 0.01), v(0, 1, 0)];
    const best = bestSense(q, twin)!;
    expect(best.lead).toBeGreaterThan(0.1); // gemessen gegen die dritte, nicht gegen den Zwilling
    expect(senseFits(best)).toBe(true);
  });
  it('zu wenig ähnlich ⇒ kein Treffer, auch mit Vorsprung; leer ⇒ nichts', () => {
    const best = bestSense(v(1, 0, 0), [v(1, 1, 0), v(0, 1, 0)])!;
    expect(best.score).toBeLessThan(0.82);
    expect(senseFits(best)).toBe(false);
    expect(bestSense(v(1, 0), [])).toBeNull();
    expect(senseNote({ i: 0, score: 0.8712, lead: 0.071 })).toBe('Sinn 0.87, Vorsprung 0.07');
  });
  it('Wetterbericht erkennen: zwei Wetterangaben zuletzt gehört; eine allein (Klima, „2 Grad“) nicht', () => {
    expect(heardWeather('Die Sonne zeigt sich, bis zu 11 Grad, in Gartow haben wir schon 11°, Dahlem 9°')).toBe(true);
    expect(heardWeather('Temperaturen im Moment zwischen 1 und 5 Grad in Berlin')).toBe(true);
    expect(heardWeather('ob wir bei 1,5 oder bei 2 Grad rauskommen. Es ist gar nicht zu spät.')).toBe(false);
    expect(heardWeather(`Heute 6 Grad, Temperaturen mild. ${'Berlins Justiz ist am Limit. '.repeat(12)}`)).toBe(false);
  });
  it('echte Werte aus der Mitschrift vom 17.12.: richtige Meldungen rein, Interview, Werbung und Verkehr raus', () => {
    const fits = (score: number, lead: number) => senseFits({ i: 0, score, lead });
    // richtig: UN-Generalsekretär, Energie Cottbus, Bürgermeister Neukölln, SPD-Spitze, Epstein-Akten
    for (const [s, l] of [
      [0.842, 0.027],
      [0.841, 0.02],
      [0.848, 0.02],
      [0.855, 0.025],
      [0.861, 0.026],
      [0.901, 0.076],
    ] as const)
      expect(fits(s, l), `${s}/${l}`).toBe(true);
    // falsch: Verkehr ⇒ „Marode Kanäle“, Werbung ⇒ Tarifstreit, KI-Interview ⇒ Familienreportage, Netflix ⇒ Sachsen-Anhalt
    for (const [s, l] of [
      [0.846, 0.019],
      [0.846, 0.002],
      [0.831, 0.02],
      [0.835, 0.021],
      [0.849, 0.008],
      [0.864, 0.011],
    ] as const)
      expect(fits(s, l), `${s}/${l}`).toBe(false);
  });
});
