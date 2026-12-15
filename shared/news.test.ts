import { describe, expect, it } from 'vitest';
import { hasNews, headlines, isBulletin, isNewsTopic, logTopic, matchTopic, MAX_TOPICS, searchWords, stems, type NewsEntry } from './news';

const now = Date.parse('2026-12-14T20:00:00Z');
const e = (title: string, text: string | null = null, at = '2026-12-14T19:00:00Z', source = 'tagesschau'): NewsEntry => ({
  title,
  text,
  at,
  source,
});

describe('Kurz gemeldet: Wörter', () => {
  it('Wortstämme ohne Füllwörter, mit Zahlen-Kürzeln, lange Wörter gekürzt', () => {
    expect(stems('G20-Gipfel hat in Miami begonnen')).toEqual(['g20', 'gipfel', 'miami']);
    expect(stems('Streik bei der BVG in Berlin')).toEqual(['streik']);
    expect(stems('Klimakonferenz')).toEqual(['klimakonfere']);
  });
  it('Suchbegriffe: die längsten Stichwörter, ohne Füllwörter und Ländernamen', () => {
    expect(searchWords('Brandenburgs Neuverschuldung zu hoch')).toEqual(['Neuverschuldung']);
    expect(searchWords('G20-Gipfel hat in Miami begonnen')).toEqual(['G20-Gipfel', 'Miami']);
  });
  it('nur der Nachrichtensender hat Kurzmeldungen', () => {
    expect(hasNews('info')).toBe(true);
    expect(hasNews('jam')).toBe(false);
    expect(hasNews(null)).toBe(false);
  });
});

describe('Kurz gemeldet: was zählt als Thema', () => {
  it('Nachrichten-Themen ja; Musik, Werbung, Sendungsnamen und Einzelwörter nein', () => {
    expect(isNewsTopic({ artist: null, title: 'Brandenburgs Neuverschuldung zu hoch' })).toBe(true);
    expect(isNewsTopic({ artist: null, title: 'Interview mit der Wirtschaftssenatorin' })).toBe(true);
    expect(isNewsTopic({ artist: 'Band', title: 'Lied' })).toBe(false);
    expect(isNewsTopic({ artist: null, title: 'Werbung' })).toBe(false);
    expect(isNewsTopic({ artist: null, title: 'Das Wetter für Berlin' })).toBe(false);
    expect(isNewsTopic({ artist: null, title: 'Nachrichten' })).toBe(false);
    expect(isNewsTopic({ artist: null, title: null })).toBe(false);
  });
});

describe('Kurz gemeldet: Meldungen zum Thema', () => {
  const g20 = e('G20-Treffen in Miami eröffnet', 'Die Staats- und Regierungschefs beraten über Handel.', '2026-12-14T18:00:00Z');
  const gipfel = e('Proteste am Rande', 'Vor dem Gipfel in Miami demonstrieren Tausende.', '2026-12-14T17:00:00Z');
  const bruecke = e('Westendbrücke: Teile werden eingehoben', null, '2026-12-14T19:30:00Z', 'rbb24');
  it('nur die beste Meldung, Fremdes fällt weg', () => {
    const extra = [1, 2].map((i) => e(`Miami: Gipfel Tag ${i}`, null, '2026-12-14T16:00:00Z'));
    expect(matchTopic('G20-Gipfel hat in Miami begonnen', [], [bruecke, gipfel, g20, ...extra], now)).toEqual([g20]);
    expect(matchTopic('Westendbrücke wird eingehoben', [], [gipfel, g20], now)).toEqual([]);
  });
  it('aus der Suche reicht ein Stichwort, sonst nicht; „Brandenburgs“ macht nicht jede Brandenburg-Meldung passend', () => {
    const hit = e('Landtag streitet über den Haushalt', 'Die Neuverschuldung steigt deutlich.');
    const topic = 'Brandenburgs Neuverschuldung zu hoch';
    expect(matchTopic(topic, [hit], [], now)).toEqual([hit]);
    expect(matchTopic(topic, [], [hit, e('Brandenburg: Neuer Radweg eröffnet')], now)).toEqual([]);
  });
  it('doppelte und über 48 h alte Meldungen fallen weg', () => {
    const old = e('G20 in Miami: Vorbereitung', null, '2026-12-10T12:00:00Z');
    expect(matchTopic('G20-Gipfel in Miami', [g20], [{ ...g20, source: 'rbb24' }, old], now)).toEqual([g20]);
  });
});

describe('Kurz gemeldet: Protokoll', () => {
  it('neues Thema oben, dasselbe noch einmal ⇒ kein neuer Eintrag, höchstens 20', () => {
    let log = logTopic([], 'Thema eins', now);
    log = logTopic(log, 'Thema eins', now + 20_000);
    expect(log).toHaveLength(1);
    expect(log[0]!.at).toBe('2026-12-14T20:00:00.000Z');
    log = logTopic(log, 'Thema zwei', now + 60_000);
    expect(log.map((x) => x.topic)).toEqual(['Thema zwei', 'Thema eins']);
    for (let i = 0; i < 30; i++) log = logTopic(log, `Thema ${i + 3}`, now + i);
    expect(log).toHaveLength(MAX_TOPICS);
    expect(log[0]!.topic).toBe('Thema 32');
  });
});

describe('Kurz gemeldet: Nachrichtenblock', () => {
  const at = (hhmm: string) => Date.parse(`2026-12-14T${hhmm}:00Z`);
  const talk = { artist: null, title: 'Landtag debattiert Haushalt' };
  it('zur vollen Stunde, :20 und :40 je 4 Minuten – oder wenn der Stream „Nachrichten“ sagt; Musik und Werbung nie', () => {
    expect(['08:00', '08:03', '08:20', '08:44'].map((t) => isBulletin(talk, at(t)))).toEqual([true, true, true, false]);
    expect(['08:04', '08:10', '08:19'].map((t) => isBulletin(talk, at(t)))).toEqual([false, false, false]);
    expect(isBulletin({ artist: null, title: 'rbb24 Nachrichten' }, at('08:10'))).toBe(true);
    expect(isBulletin({ artist: 'Band', title: 'Lied' }, at('08:00'))).toBe(false);
    expect(isBulletin({ artist: null, title: 'Werbung' }, at('08:00'))).toBe(false);
  });
  it('neueste Meldungen zuerst, höchstens 5, ohne Doppelte, ohne alte und ohne Zeit', () => {
    const t = (h: number) => new Date(now - h * 3_600_000).toISOString();
    const list = [e('A', null, t(2)), e('B', null, t(0.5)), e('b', null, t(0.4)), e('Alt', null, t(4)), e('Ohne')];
    list[4]!.at = null;
    expect(headlines(list, now).map((x) => x.title)).toEqual(['b', 'A']);
    const many = [1, 2, 3, 4, 5, 6].map((i) => e(`M${i}`, null, t(i / 10)));
    expect(headlines(many, now)).toHaveLength(5);
  });
});
