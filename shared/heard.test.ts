import { describe, expect, it } from 'vitest';
import { dropUnmatched, heardTopic, keywords, logHeard, sameSubject } from './heard';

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
    expect(heardTopic(HEARD)).toBe('Landwirte · Agrardiesel · Sternfahrt');
    expect(heardTopic('Guten Morgen, hier ist das Inforadio.')).toBeNull();
  });
  it('dasselbe Thema ⇒ kein neuer Eintrag, neues oben; gehörte ohne Meldung fallen später weg', () => {
    let log = logHeard([], 'Landwirte · Sternfahrt · Traktoren', now);
    log = logHeard(log, 'Sternfahrt · Polizei', now + 20_000);
    expect(log.map((e) => e.topic)).toEqual(['Landwirte · Sternfahrt · Traktoren']);
    log = logHeard(log, 'Landtag · Doppelhaushalt', now + 40_000);
    expect(log.map((e) => [e.topic, e.heard])).toEqual([
      ['Landtag · Doppelhaushalt', true],
      ['Landwirte · Sternfahrt · Traktoren', true],
    ]);
    expect(dropUnmatched(log, now + 60_000, 180_000)).toHaveLength(2);
    expect(dropUnmatched(log, now + 200_000, 180_000).map((e) => e.topic)).toEqual(['Landtag · Doppelhaushalt']);
    expect(sameSubject('Landwirte · Sternfahrt', 'Kürzungen · Agrardiesel')).toBe(false);
  });
});
