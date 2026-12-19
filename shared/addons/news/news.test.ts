import { describe, expect, it } from 'vitest';
import { hasNews, matchTopic, meets, nearest, searchPairs, searchWords, stems, type NewsEntry } from './news';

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
    expect(stems('Streik bei der BVG in Berlin')).toEqual(['bvg', 'streik']);
    expect(stems('Klimakonferenz')).toEqual(['klimakonfere']);
    expect(stems('Sparen fürs Alter: Das bietet der ETF-Markt')).toEqual(['etf', 'sparen', 'fürs', 'alter', 'bietet', 'markt']);
    expect(stems('AfD-Spitzenkandidat')).toEqual(['afd', 'spitzenkandid']);
    expect(stems('Die EU und die US-Regierung, TV')).toEqual(['regieru']); // zwei Buchstaben passten sonst zu Euro, Europa …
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

describe('Kurz gemeldet: Meldungen zum Thema', () => {
  const g20 = e('G20-Treffen in Miami eröffnet', 'Die Staats- und Regierungschefs beraten über Handel.', '2026-12-14T18:00:00Z');
  const gipfel = e('Proteste am Rande', 'Vor dem Gipfel in Miami demonstrieren Tausende.', '2026-12-14T17:00:00Z');
  const bruecke = e('Westendbrücke: Teile werden eingehoben', null, '2026-12-14T19:30:00Z', 'rbb24');
  it('nur die beste Meldung, Fremdes fällt weg', () => {
    const extra = [1].map((i) => e(`Miami: Gipfel Tag ${i}`, null, '2026-12-14T16:00:00Z'));
    expect(matchTopic('G20-Gipfel hat in Miami begonnen', [], [bruecke, gipfel, g20, ...extra], now)).toEqual([g20]);
    expect(matchTopic('Westendbrücke wird eingehoben', [], [gipfel, g20], now)).toEqual([]);
  });
  it('zwei verschiedene Stichworte nötig – auch aus der Suche; ein falsch verstandenes Wort reicht nicht', () => {
    const topic = 'Wildkatzen · Haushalt · Totholzstab';
    const politik = e('Bundestag beschließt den Haushalt', 'Die Neuverschuldung steigt deutlich.');
    const katze = e('Wildkatzen kehren zurück', 'Im Totholz finden die Tiere Verstecke.');
    expect(matchTopic(topic, [politik], [], now)).toEqual([]);
    expect(matchTopic(topic, [politik, katze], [], now)).toEqual([katze]);
    expect(matchTopic('Wildkatzen', [katze], [], now)).toEqual([]);
    // beide Stichworte nur im Text, keins in der Überschrift ⇒ nur am Rand erwähnt
    expect(matchTopic('Totholzstab · Neuverschuldung', [katze, politik], [], now)).toEqual([]);
  });
  it('doppelte und über 48 h alte Meldungen fallen weg', () => {
    const old = e('G20 in Miami: Vorbereitung', null, '2026-12-10T12:00:00Z');
    expect(matchTopic('G20-Gipfel in Miami', [g20], [{ ...g20, source: 'rbb24' }, old], now)).toEqual([g20]);
  });
});

describe('Kurz gemeldet: verhörte Wörter', () => {
  it('lange Wörter mit einem (ab 13 Buchstaben zwei) falschen Buchstaben passen, kurze nicht', () => {
    const s = (w: string) => stems(w)[0]!;
    expect(meets(s('Necklenburg-Vorpommern'), s('Mecklenburg'))).toBe(true);
    expect(meets(s('Altersforsorge-Depost'), s('Altersvorsorge'))).toBe(true);
    expect(meets(s('Präsidium'), s('Präsident'))).toBe(false);
    expect(meets(s('Bundestag'), s('Bundesrat'))).toBe(false);
    expect(meets(s('Landtag'), s('Landrat'))).toBe(false);
  });
  it('Land und Bund bleiben getrennt: zwei andere Buchstaben am Wortanfang sind kein Verhörer', () => {
    const s = (w: string) => stems(w)[0]!;
    expect(meets(s('Landesregierung'), s('Bundesregierung'))).toBe(false);
    expect(meets(s('Landesverfassungsgericht'), s('Bundesverfassungsgericht'))).toBe(false);
    expect(meets(s('Landesinnenminister'), s('Bundesinnenminister'))).toBe(false);
    const bund = e('Bundesregierung beschließt Haushalt');
    expect(matchTopic('Landesregierung · Haushalt', [bund], [], now)).toEqual([]);
  });
  it('aus dem echten Protokoll: verhörtes Wort plus richtiges finden die Meldung', () => {
    const mv = e('Mecklenburg-Vorpommern plant neue Regeln', 'Die Ministerpräsidentin stellte den Plan vor.');
    expect(matchTopic('Necklenburg · Ministerpräsidentin', [mv], [], now)).toEqual([mv]); // ohne Unschärfe: nur 1 Stichwort
  });
});

describe('Kurz gemeldet: Protokoll vom 16.12.', () => {
  it('gehörtes Wort steckt in einem zusammengesetzten Wort der Meldung', () => {
    const swap = e('Ukraine und Russland setzen Gefangenenaustausch fort', 'Vertreter beider Seiten sprechen über ein Friedensabkommen.');
    expect(matchTopic('Austausch · Friedensabkommen · Vertretern · Gesprächen', [swap], [], now)).toEqual([swap]);
    expect(matchTopic('Tausch · Friedensabkommen', [swap], [], now)).toEqual([]); // kurze Wörter nicht
  });
  it('nur Allerweltswörter der Landespolitik reichen nicht – ein besonderes Wort muss dabei sein', () => {
    const landtag = e(
      'AfD-Antrag: Landtag stimmt für Kündigung von Medienstaatsverträgen',
      'Die Fraktion und die Landesregierung streiten.',
    );
    const more = [1, 2].map((i) => e(`AfD ${i}: Landesregierung im Landtag`, 'Die Fraktion berät.'));
    const all = [landtag, ...more];
    const topic = 'BSW · Firmeninsolvenzen · AfD-Fraktionchef · Landesregierung · Rekorddoppelhaushalt · Haushaltspolitik';
    expect(matchTopic(topic, [], all, now)).toEqual([]);
    expect(matchTopic('Medienstaatsverträge · AfD-Fraktion · Landesregierung', [], all, now)).toEqual([landtag]);
  });
  it('Protokoll 17:30: zwei gehörte Wörter, die dasselbe Wort der Meldung treffen, zählen einmal', () => {
    const berlin = e('Rot-Grün-Rot in Berlin: SPD streitet über künftige Koalition', 'Die Gespräche ziehen sich.');
    expect(matchTopic('Koalitionsverhandlungen · Mecklenburg-Vorpammern · Koalitionsausschuss', [berlin], [], now)).toEqual([]);
  });
  it('Protokoll 17:23: das große Thema des Tages steht in vielen Listen – doppelte zählen einmal, viele Treffer reichen', () => {
    const lsa = e(
      'Sachsen-Anhalt: Landtagsmehrheit unterstützt AfD-Antrag zur Kündigung von Medienstaatsverträgen',
      'In Magdeburg stimmte die Fraktion zu.',
    );
    const more = [1, 2].map((i) => e(`Medienstaatsverträge ${i}: Sachsen-Anhalt plant Kündigung`, 'Die Fraktion berät.'));
    // dieselbe Meldung in zwei Listen zählt einmal ⇒ „Medienstaatsverträge“ steht in 3 Meldungen, kein Allerweltswort
    const all = [lsa, { ...lsa, source: 'rbb24' }, ...more];
    // zwei Treffer ohne besonderes Wort reichen nicht; mit Magdeburg (nur in einer Meldung) schon
    expect(matchTopic('Medienstaatsverträge · Fraktion · Wahlversprechen', [], all, now)).toEqual([]);
    expect(matchTopic('Medienstaatsverträge · Magdeburg · Wahlversprechen', [], all, now)).toEqual([lsa]);
    // viele Wörter, fünf Treffer: reicht auch ohne besonderes Wort
    const pool = 'Medienstaatsverträge · Sachsen-Anhalt · Kündigung · Dezember · Fraktion · Wahlversprechen · Alternative';
    expect(matchTopic(pool, [], all, now)).toEqual([lsa]);
  });
  it('ARD und rbb sind keine Stichwörter', () => {
    expect(stems('RBB ARD SPD')).toEqual(['spd']);
  });
});

describe('Kurz gemeldet: Suche und Protokoll', () => {
  it('Suche je zwei Stichwörter, damit ein falsch verstandenes Wort nicht alles verhindert', () => {
    expect(searchPairs('Wildkatzen · Armbrotztusche · Totholzstab')).toEqual([
      ['Armbrotztusche', 'Totholzstab'],
      ['Armbrotztusche', 'Wildkatzen'],
      ['Totholzstab', 'Wildkatzen'],
    ]);
    expect(searchPairs('Neuverschuldung')).toEqual([['Neuverschuldung']]);
    expect(searchPairs('und · der')).toEqual([]);
  });
  it('gesammelte Stichwörter eines Beitrags finden die Meldung (Beispiel aus dem echten Protokoll)', () => {
    const etf = e('Sparen fürs Alter: Das bietet der ETF-Markt', 'Immer mehr Menschen legen Geld in Fonds an.');
    expect(matchTopic('Altersvorsorge-Depot · Diversifikation', [etf], [], now)).toEqual([]); // nur „Alter“
    expect(matchTopic('Altersvorsorge-Depot · Diversifikation · Fondsanteile', [etf], [], now)).toEqual([etf]); // + „Fonds“ im Text
  });
  it('Beispiele aus dem echten Protokoll: gesammelte Allerweltswörter führen nicht zu fremden Meldungen', () => {
    const kiew = e(
      'Raketenbeschuss durch Russland: Angriffe auf Kiew mit mehreren Toten',
      'Die Angriffe trafen die Infrastruktur der Stadt.',
    );
    const patriot = e('NATO-Länder kaufen Patriot-Raketen', 'Deutschland und weitere Länder bestellen Systeme zur Sicherheit.');
    const dobrindt = e('Dobrindt will Vergesellschaftungen per Gesetz erschweren', 'Die Länder sollen weniger Spielraum haben.');
    const rest = [1, 2, 3].map((i) => e(`Meldung ${i}: Angriffe und Infrastruktur`, 'Länder beraten über ein Gesetz.'));
    const all = [kiew, patriot, dobrindt, ...rest];
    const pool = (t: string) => matchTopic(t, [], all, now);
    expect(pool('Patientendaten · Infrastruktur · Vorschriften · Institution · Blutbänke · Angriffe · Cyberangriffe · Sicherheit')).toEqual(
      [],
    );
    expect(pool('Gesundheits-Sicherheitsgesetz · Situationen · Deutschland · Vorstellungen · Ländern · Beziehung')).toEqual([]);
    expect(pool('Länder · Zweigetzfall · Dingen · Ausmaß · Nachbarschaft · Vorstellungen · Gesetze · Arbeit')).toEqual([]);
    // das Echte bleibt: „Vergesellschaftung · Wohnungskonzern · Gesetz“ traf um 10:40 zu Recht
    expect(pool('Vergesellschaftung · Wohnungskonzern · Dobrindt')).toEqual([dobrindt]);
  });
  it('beste knapp verfehlte Meldung mit Treffern', () => {
    const katze = e('Wildkatzen kehren zurück', 'Im Wald leben wieder mehr Tiere.');
    expect(nearest('Wildkatzen · Haushalt', [], [katze], now)).toEqual({ title: katze.title, hits: 1, inText: [] });
    // gehörte Wörter, die nur im Kurztext stehen, nennt das Protokoll (für shared/addons/news/news-cases.txt)
    const wald = e('Wildkatzen kehren zurück', 'Im Harz leben wieder mehr Tiere.');
    expect(nearest('Wildkatzen · Harz · Haushalt', [], [wald], now)).toEqual({ title: wald.title, hits: 2, inText: ['Harz'] });
    expect(nearest('Brücke · Haushalt', [], [katze], now)).toBeNull();
  });
});
