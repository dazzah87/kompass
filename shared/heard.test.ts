import { describe, expect, it } from 'vitest';
import { dropUnmatched, heardTopic, keywords, logHeard, mergeTopic, sameSubject } from './heard';

const HEARD =
  'Rund 300 Landwirte sind heute mit ihren Traktoren zu einer Sternfahrt nach Berlin aufgebrochen. Sie protestieren ' +
  'gegen die geplanten Kürzungen beim Agrardiesel. Die Landwirte wollen bis zum Abend bleiben, sagt die Polizei.';
const now = Date.parse('2026-12-15T08:00:00Z');

describe('Mithören: Thema aus gehörtem Text', () => {
  it('auffälligste Hauptwörter, häufigstes, dann längstes zuerst; ohne Füllwörter, Orte wie Berlin und typische Satzanfänge', () => {
    expect(keywords(HEARD)).toEqual(['Landwirte', 'Agrardiesel', 'Sternfahrt']);
    expect(keywords('Die BVG streikt. Der Streik der BVG trifft Pendler.')).toEqual(['BVG', 'Pendler', 'Streik']);
    expect(keywords('Unterdessen sagte er, das sei gut. Vielen Dank.')).toEqual([]);
  });
  it('Thema nur mit mindestens 2 Stichwörtern', () => {
    expect(heardTopic(HEARD)).toBe('Landwirte · Agrardiesel · Sternfahrt · Traktoren');
    expect(heardTopic('Guten Morgen, hier ist das Inforadio.')).toBeNull();
    // Wetter und Verkehr haben keine Meldung (Protokoll 16.12.: „Grad · Tiefstemperaturen“ vermischte den nächsten Beitrag)
    expect(heardTopic('Heute bis 5 Grad, Tiefstemperaturen um null. Auf der Straße Glätte, Sperrung auf der Spur.')).toBeNull();
    expect(heardTopic('Im Norden Werte um null, im Süden mild. Am Donnerstag Vorsicht vor Glätte.')).toBeNull();
    // Protokoll 16.12. abends: Monate und Allerweltswörter vermischten sonst Beiträge
    expect(heardTopic('Im Januar ist das im Zweifelsfall ein Punkt für die Organisation, hier im Info-Radio.')).toBeNull();
  });

  it('Zwei-Buchstaben-Kürzel (EU, US) gehören nicht ins Thema – beim Sammeln standen sie sonst doppelt darin', () => {
    expect(heardTopic('Die EU und die US streiten über Zölle. Die EU droht mit Zöllen auf Whiskey.')).toBe('Whiskey · Zöllen · Zölle');
    expect(heardTopic('EU und US, EU und US.')).toBeNull();
    const t0 = Date.parse('2026-12-16T10:00:00Z');
    const a = heardTopic('Die EU berät über den Gipfel, der Gipfel in Brüssel.')!;
    const log = logHeard(logHeard([], a, t0), heardTopic('Die EU berät über den Gipfel und die Wahl, die Wahl.')!, t0 + 20_000);
    expect(log).toHaveLength(1);
    expect(log[0]!.topic.split(' · ').filter((w) => w === 'EU')).toHaveLength(0);
  });
  it('dasselbe Thema ⇒ kein neuer Eintrag (sammelt die Stichwörter), neues oben; gehörte ohne Meldung fallen später weg', () => {
    let log = logHeard([], 'Landwirte · Sternfahrt · Traktoren', now);
    log = logHeard(log, 'Sternfahrt · Polizei', now + 20_000);
    expect(log.map((e) => e.topic)).toEqual(['Sternfahrt · Polizei · Landwirte · Traktoren']);
    log = logHeard(log, 'Landtag · Doppelhaushalt', now + 40_000);
    expect(log.map((e) => [e.topic, e.heard])).toEqual([
      ['Landtag · Doppelhaushalt', true],
      ['Sternfahrt · Polizei · Landwirte · Traktoren', true],
    ]);
    expect(dropUnmatched(log, now + 60_000, 180_000)).toHaveLength(2);
    expect(dropUnmatched(log, now + 200_000, 180_000).map((e) => e.topic)).toEqual(['Landtag · Doppelhaushalt']);
    expect(sameSubject('Landwirte · Sternfahrt', 'Kürzungen · Agrardiesel')).toBe(false);
  });
  it('mit Meldung: ein gemeinsames Wort reicht nicht – sonst stünde die alte Meldung beim neuen Beitrag mit „Live“', () => {
    const hit = {
      title: 'Bundestag beschließt Haushalt',
      text: 'Der Haushalt für 2027 steht.',
      at: '2026-12-16T09:00:00Z',
      source: 'tagesschau',
    };
    const base = [{ ...logHeard([], 'Haushalt · Bundestag', now)[0]!, items: [hit] }];
    const next = logHeard(base, 'Bundestag · Fußball · Bayern', now + 60_000);
    expect(next.map((e) => [e.topic, e.items.length])).toEqual([
      ['Bundestag · Fußball · Bayern', 0],
      ['Haushalt · Bundestag', 1],
    ]);
    // passt zur gefundenen Meldung bzw. zwei gemeinsame Wörter ⇒ derselbe Beitrag, Stichwörter sammeln sich
    expect(logHeard(base, 'Bundestag · Haushalt · Schuldenbremse', now + 60_000)).toHaveLength(1);
    expect(logHeard(base, 'Haushalt · Kürzungen', now + 60_000)).toHaveLength(2);
  });
  it('ein Beitrag sammelt seine Stichwörter (neue vorn, höchstens 8, Wortstämme nur einmal)', () => {
    expect(mergeTopic('ETF-Markt · Anlagemöglichkeiten', 'Altersvorsorge-Depot · ETF-Markt')).toBe(
      'Altersvorsorge-Depot · ETF-Markt · Anlagemöglichkeiten',
    );
    expect(mergeTopic('A1 · B1 · C1 · D1 · E1 · F1 · G1 · H1'.replace(/1/g, 'aaaa'), 'Zzzzz').split(' · ')).toHaveLength(8);
  });
});
