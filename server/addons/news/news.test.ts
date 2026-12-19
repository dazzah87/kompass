import { afterEach, describe, expect, it, vi } from 'vitest';
import { stationById } from '../../../shared/addons/music/home.ts';

const G20 = 'Der G20-Gipfel hat in Miami begonnen. In Miami beraten die Regierungschefs.';
const DEBT = 'Die Neuverschuldung in Brandenburg ist zu hoch, sagt der Rechnungshof. Die Neuverschuldung steigt weiter.';
/** Was Kompass gerade „hört“ (server/addons/news/listen.ts) */
const ear = vi.hoisted(() => ({ live: true, state: 'live', text: null as string | null, heard: [] as { at: string; text: string }[] }));
vi.mock('./listen.ts', () => ({ hearing: vi.fn(() => ({ ...ear })) }));
/** Sinn-Vergleich (server/addons/news/sense.ts): aus, außer ein Test schaltet ihn ein und gibt die Fingerabdrücke vor */
const brain = vi.hoisted(() => ({ on: false, vec: (_t: string): number[] | null => null }));
const { writeMitschrift } = vi.hoisted(() => ({ writeMitschrift: vi.fn() }));
vi.mock('./mitschrift.ts', () => ({ writeMitschrift }));
vi.mock('./sense.ts', () => ({
  senseUsable: () => brain.on,
  senseVectors: vi.fn(async (texts: string[]) => texts.map((t) => brain.vec(t))),
}));
const { newsFor, resetNews } = await import('./news.ts');
const { parseRss, parseTagesschau } = await import('./newsSources.ts');

const info = stationById('info')!;
const now = Date.parse('2026-12-14T20:10:00Z');
ear.text = G20;
afterEach(() => {
  resetNews();
  vi.restoreAllMocks();
  ear.live = true;
  ear.state = 'live';
  ear.text = G20;
  ear.heard = [];
  brain.on = false;
});

const rss = (items: string) => `<?xml version="1.0"?><rss version="2.0"><channel><title>Feed</title>${items}</channel></rss>`;
const RBB = rss(`
  <item><title>Westendbr&#252;cke: Teile werden eingehoben</title><link>https://example.org/a</link><description></description><pubDate>Mon, 14 Dec 2026 19:30:00 +0100</pubDate></item>
  <item><title></title><description>ohne Überschrift</description></item>`);
const TS = rss(`
  <item><title><![CDATA[G20-Treffen in Miami eröffnet]]></title><description><![CDATA[<p>Die Staats- &amp; Regierungschefs beraten.</p>]]></description><pubDate>Mon, 14 Dec 2026 18:00:00 +0100</pubDate></item>`);
const API = JSON.stringify({
  news: [
    {
      title: 'Landtag beschließt Haushalt',
      firstSentence: 'Die <b>Neuverschuldung</b> steigt.',
      date: '2026-12-14T20:55:00.000+01:00',
      type: 'story',
      shareURL: 'https://example.org/b',
    },
    { title: 'Ganze Sendung', date: '2026-12-14T20:50:00.000+01:00', type: 'video' },
  ],
});
const SEARCH = JSON.stringify({
  searchResults: [
    {
      title: 'Rechnungshof: Land plant Kredite',
      firstSentence: 'Die Neuverschuldung soll steigen, mahnt der Rechnungshof.',
      date: '2026-12-13T12:00:00.000+01:00',
      type: 'story',
    },
  ],
});

/** Antwort je Adresse; `fail` = Teil der Adresse, die gerade nicht erreichbar ist */
const net = (fail?: string) =>
  vi.fn(async (url: string) => {
    if (fail && url.includes(fail)) throw new Error('HTTP 503');
    if (url.includes('rbb24')) return RBB;
    if (url.includes('/search/')) return SEARCH;
    if (url.includes('/api2u/news/')) return API;
    return TS;
  });

describe('Kurzmeldungen: Quellen lesen', () => {
  it('RSS: Überschrift, Kurztext ohne HTML, Zeit; leere Überschrift fällt weg; kein Link', () => {
    expect(parseRss(TS, 'tagesschau')).toEqual([
      {
        title: 'G20-Treffen in Miami eröffnet',
        text: 'Die Staats- & Regierungschefs beraten.',
        at: '2026-12-14T17:00:00.000Z',
        source: 'tagesschau',
      },
    ]);
    expect(parseRss(RBB, 'rbb24')).toEqual([
      { title: 'Westendbrücke: Teile werden eingehoben', text: null, at: '2026-12-14T18:30:00.000Z', source: 'rbb24' },
    ]);
    expect(JSON.stringify(parseRss(RBB, 'rbb24'))).not.toContain('example.org');
  });
  it('tagesschau-Schnittstelle: nur Meldungen (keine Videos), Text ohne HTML, kein Link; fremder Aufbau ⇒ nichts', () => {
    expect(parseTagesschau(API, 'tagesschau')).toEqual([
      { title: 'Landtag beschließt Haushalt', text: 'Die Neuverschuldung steigt.', at: '2026-12-14T19:55:00.000Z', source: 'tagesschau' },
    ]);
    expect(parseTagesschau('{"x":1}', 's')).toEqual([]);
    expect(parseTagesschau('[1,2]', 's')).toEqual([]);
  });
  it('lange Texte werden gekürzt – auch offene Klammern ohne Ende', () => {
    const [a] = parseRss(rss(`<item><title>T</title><description>${'x'.repeat(900)}</description></item>`), 's');
    expect(a!.text).toHaveLength(400);
    const [b] = parseRss(rss(`<item><title>T</title><description>${'<'.repeat(200_000)}</description></item>`), 's');
    expect(b!.text!.length).toBeLessThanOrEqual(400);
  });
});

describe('Kurz gemeldet: Protokoll der Themen', () => {
  it('Gehörtes ⇒ Thema mit passender Meldung, „Hört mit“; Quellen höchstens alle 3 min', async () => {
    const get = net();
    const res = await newsFor(info, get, now);
    expect(res).toMatchObject({ current: true, ear: 'live' });
    expect(res.entries.map((x) => [x.topic, x.heard, x.items.map((n) => n.title)])).toEqual([
      ['Miami · Regierungschefs · Gipfel', true, ['G20-Treffen in Miami eröffnet']],
    ]);
    expect(res.updated).toBe('2026-12-14T20:10:00.000Z');
    const calls = get.mock.calls.length;
    expect(calls).toBe(12); // rbb24, tagesschau RSS, Nachrichten, Berlin/Brandenburg, 5 Ressorts, Suche je zwei Stichwörter (3×)
    expect(
      get.mock.calls.filter(([u]) => u.includes('/search/')).map(([u]) => decodeURIComponent(u.split('searchText=')[1]!.split('&')[0]!)),
    ).toEqual(['Regierungschefs Gipfel', 'Regierungschefs Miami', 'Gipfel Miami']);
    await newsFor(info, get, now + 60_000);
    expect(get).toHaveBeenCalledTimes(calls);
    // Mithören startet sofort (vor dem Laden); der Spickzettel aus den Schlagzeilen geht beim nächsten Abruf mit
    const { hearing } = await import('./listen.ts');
    const hints = vi
      .mocked(hearing)
      .mock.calls.slice(-2)
      .map((c) => c[2]);
    expect(hints[0]).toBe('');
    expect(hints[1]).toMatch(/Westendbrücke/);
  });
  it('Server-Protokoll: Gehörtes, Treffer und verworfene Themen mit der knapp verfehlten Meldung', async () => {
    const info_ = vi.spyOn(console, 'log').mockImplementation(() => {});
    await newsFor(info, net(), now);
    ear.text = 'Der Genetiker forscht an Wildkatzen. Wildkatzen leben im Harz, sagt der Genetiker.';
    await newsFor(info, net(), now + 10_000);
    ear.text = DEBT;
    await newsFor(info, net(), now + 10_000 + 4 * 60_000);
    const lines = info_.mock.calls.map(([l]) => String(l));
    expect(lines).toContain(
      '[home] Gehört mit Meldung: „Miami · Regierungschefs · Gipfel“ → „G20-Treffen in Miami eröffnet“ (Kurztext: Regierungschefs)',
    );
    expect(lines.some((l) => /^\[home\] Gehört: „.*Wildkatzen/.test(l))).toBe(true);
    expect(lines.some((l) => /^\[home\] Gehört ohne Meldung: „.*Wildkatzen/.test(l))).toBe(true);
    expect(lines.some((l) => l.includes('Suche gestört'))).toBe(false);
  });
  it('Server-Protokoll: gestörte Suche steht dabei – sonst sähe sie aus wie „nichts gefunden“', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    ear.text = 'Der Genetiker forscht an Wildkatzen. Wildkatzen leben im Harz, sagt der Genetiker.';
    await newsFor(info, net('/search/'), now);
    ear.text = DEBT;
    await newsFor(info, net('/search/'), now + 4 * 60_000);
    const lines = log.mock.calls.map(([l]) => String(l));
    expect(lines.some((l) => /^\[home\] Gehört ohne Meldung: „.*Wildkatzen.*\(Suche gestört\)$/.test(l))).toBe(true);
  });
  it('Server-Protokoll: Suche gerade gestört, obwohl sie vor Kurzem noch ging – steht trotzdem dabei', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    ear.text = 'Der Genetiker forscht an Wildkatzen. Wildkatzen leben im Harz, sagt der Genetiker.';
    await newsFor(info, net(), now); // Suche geht, findet nichts Passendes
    await newsFor(info, net('/search/'), now + 190_000); // Beitrag läuft weiter, neue Suche scheitert
    ear.text = DEBT;
    await newsFor(info, net(), now + 200_000);
    const lines = log.mock.calls.map(([l]) => String(l));
    expect(lines.some((l) => /^\[home\] Gehört ohne Meldung: „.*Wildkatzen.*\(Suche gestört\)$/.test(l))).toBe(true);
  });
  it('zwei Geräte fragen gleichzeitig: die Abrufe laufen nacheinander, kein Thema geht verloren', async () => {
    let open = () => {};
    const gate = new Promise<void>((r) => (open = r));
    const get = vi.fn(async (url: string) => {
      await gate;
      return net()(url);
    });
    const first = newsFor(info, get, now);
    await vi.waitFor(() => expect(get).toHaveBeenCalled());
    ear.text = DEBT;
    const second = newsFor(info, net(), now + 60_000);
    open();
    await first;
    const res = await second;
    expect(res.entries.map((x) => x.topic)).toEqual(['Neuverschuldung · Rechnungshof', 'Miami · Regierungschefs · Gipfel']);
  });
  it('Themenwechsel: neues oben, altes bleibt mit seiner Meldung; Werbung/Musik ⇒ kein Eintrag, nichts „läuft gerade“', async () => {
    await newsFor(info, net(), now);
    ear.text = DEBT;
    const res = await newsFor(info, net(), now + 60_000);
    expect(res.entries.map((x) => [x.topic, x.items.map((n) => n.title)])).toEqual([
      ['Neuverschuldung · Rechnungshof', ['Rechnungshof: Land plant Kredite']], // aus der Suche
      ['Miami · Regierungschefs · Gipfel', ['G20-Treffen in Miami eröffnet']],
    ]);
    ear.text = 'Werbung: Jetzt Möbel kaufen.';
    const ad = await newsFor(info, net(), now + 120_000);
    expect(ad.current).toBe(false);
    expect(ad.entries).toHaveLength(2);
  });
  it('steht die Meldung, wird nicht mehr gesucht; Zeit = seit wann sie da ist; eine Meldung nur bei einem Thema', async () => {
    ear.text = DEBT;
    const none = vi.fn(async (url: string) =>
      url.includes('/search/') ? JSON.stringify({ searchResults: [] }) : url.includes('rbb24') ? RBB : TS,
    );
    const first = await newsFor(info, none, now);
    expect(first.entries[0]!.found).toBeUndefined();
    const later = await newsFor(info, net(), now + 200_000); // Beitrag läuft weiter, Suche hat 3 min Speicher
    expect(later.entries[0]).toMatchObject({ at: new Date(now).toISOString(), found: new Date(now + 200_000).toISOString() });
    const get = net();
    const again = await newsFor(info, get, now + 210_000); // dasselbe Thema, Meldung steht schon
    expect(get.mock.calls.filter(([u]) => u.includes('/search/'))).toEqual([]);
    expect(again.entries[0]!.found).toBe(later.entries[0]!.found);
    // späteres Thema (nach einem anderen Beitrag), das zur selben Meldung passen würde ⇒ bekommt sie nicht noch einmal
    ear.text = G20;
    await newsFor(info, net(), now + 215_000);
    ear.text = 'Der Rechnungshof warnt: Die Kredite wachsen. Kredite bleiben teuer, sagt der Rechnungshof.';
    const other = await newsFor(info, net(), now + 220_000);
    expect(other.entries.map((x) => x.items.map((n) => n.title))).toEqual([
      [],
      ['G20-Treffen in Miami eröffnet'],
      ['Rechnungshof: Land plant Kredite'],
    ]);
  });
  it('Sinn-Vergleich eingerichtet: entscheidet nach dem Sinn (auch ohne gemeinsames Wort), Protokoll mit den Werten', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    brain.on = true;
    // das Gehörte passt dem Sinn nach zur Westendbrücke, obwohl kein Stichwort übereinstimmt
    brain.vec = (t) => (t.startsWith('query:') ? [1, 0] : t.includes('Westendbrücke') ? [0.96, 0.28] : [0.6, 0.8]);
    const res = await newsFor(info, net(), now);
    expect(res.entries[0]!.items.map((n) => n.title)).toEqual(['Westendbrücke: Teile werden eingehoben']);
    expect(log.mock.calls.map(([l]) => String(l))).toContain(
      '[home] Gehört mit Meldung: „Miami · Regierungschefs · Gipfel“ → „Westendbrücke: Teile werden eingehoben“ (Sinn 0.96, Vorsprung 0.36)',
    );
  });
  it('Mitschrift: Meldungsliste nur, wenn neu; Gehörtes mit den ähnlichsten Meldungen und der Entscheidung, nur wenn neu gehört', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    writeMitschrift.mockClear();
    brain.on = true;
    brain.vec = (t) => (t.startsWith('query:') ? [1, 0] : t.includes('Westendbrücke') ? [0.96, 0.28] : [0.6, 0.8]);
    await newsFor(info, net(), now);
    await newsFor(info, net(), now + 5_000); // dasselbe gehört, dieselben Listen ⇒ nichts Neues
    const lines = writeMitschrift.mock.calls.map(([l]) => l as { t: string });
    expect(lines.map((l) => l.t)).toEqual(['news', 'sense']);
    expect(lines[0]).toMatchObject({
      items: expect.arrayContaining([expect.objectContaining({ title: 'Westendbrücke: Teile werden eingehoben' })]),
    });
    expect(lines[1]).toMatchObject({
      kind: 'jetzt',
      start: new Date(now).toISOString(),
      text: G20,
      topic: 'Miami · Regierungschefs · Gipfel',
      pick: 'Westendbrücke: Teile werden eingehoben',
      lead: 0.36,
      top: [{ title: 'Westendbrücke: Teile werden eingehoben', score: 0.96 }, expect.objectContaining({ score: 0.6 }), expect.anything()],
    });
  });
  it('Sinn-Vergleich: passt erst der ganze Beitrag (mehr gesagt als in den letzten ~20 s), zählt dessen Treffer', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    brain.on = true;
    const ask = (t: string) => (t.includes('Brücke') ? [1, 0] : [0, 1]);
    brain.vec = (t) => (t.startsWith('query:') ? ask(t) : t.includes('Westendbrücke') ? [0.96, 0.28] : [0.6, 0.8]);
    const at = (ms: number) => new Date(now - ms).toISOString();
    ear.heard = [
      { at: at(90_000), text: 'Die Brücke von gestern.' }, // vor dem Beitrag ⇒ zählt nicht
      { at: at(15_000), text: 'An der Westend-Brücke wird gebaut.' },
      { at: at(5_000), text: G20 },
    ];
    expect((await newsFor(info, net(), now)).entries[0]!.items.map((n) => n.title)).toEqual(['Westendbrücke: Teile werden eingehoben']);
    ear.heard = [{ at: at(5_000), text: G20 }]; // nur das zuletzt Gehörte ⇒ nichts eindeutig
    resetNews();
    expect((await newsFor(info, net(), now)).entries[0]!.items).toEqual([]);
  });
  it('Sinn-Vergleich: zu wenig ähnlich ⇒ keine Meldung (auch wenn Stichwörter passen); gestört ⇒ Wortabgleich', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    brain.on = true;
    brain.vec = (t) => (t.startsWith('query:') ? [1, 0] : [0.8, 0.6]);
    expect((await newsFor(info, net(), now)).entries[0]!.items).toEqual([]);
    resetNews();
    brain.vec = () => null; // Modell gestört
    expect((await newsFor(info, net(), now)).entries[0]!.items.map((n) => n.title)).toEqual(['G20-Treffen in Miami eröffnet']);
  });
  it('Thema ohne Treffer wird weiter gesucht und bekommt seine Meldung später', async () => {
    ear.text = DEBT;
    const none = vi.fn(async (url: string) =>
      url.includes('/search/') ? JSON.stringify({ searchResults: [] }) : url.includes('rbb24') ? RBB : TS,
    );
    expect((await newsFor(info, none, now)).entries[0]!.items).toEqual([]);
    ear.text = 'Werbung: Jetzt Möbel kaufen.';
    const later = await newsFor(info, net(), now + 200_000); // Suche hat 3 min Speicher
    expect(later.entries[0]!.items.map((n) => n.title)).toEqual(['Rechnungshof: Land plant Kredite']);
  });
  it('Quelle gestört ⇒ ihr letzter Stand bleibt, Log einmal, neuer Versuch nach 30 s', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await newsFor(info, net(), now);
    const broken = net('rbb24');
    const res = await newsFor(info, broken, now + 181_000);
    expect(res.updated).toBe(new Date(now + 181_000).toISOString());
    await newsFor(info, broken, now + 191_000);
    expect(broken.mock.calls.filter(([u]) => u.includes('rbb24'))).toHaveLength(1);
    await newsFor(info, broken, now + 212_000);
    expect(broken.mock.calls.filter(([u]) => u.includes('rbb24'))).toHaveLength(2);
    expect(warn).toHaveBeenCalledTimes(1);
  });
  it('kaputte oder leere Antwort zählt wie ein Ausfall (keine Fehlerseite)', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const garbled = vi.fn(async (url: string) =>
      url.includes('/api2u/') ? '{kaputt' : url.includes('rbb24') ? '<html>Bitte zustimmen</html>' : TS,
    );
    const res = await newsFor(info, garbled, now);
    expect(res.entries[0]!.items.map((n) => n.title)).toEqual(['G20-Treffen in Miami eröffnet']);
  });
  it('nichts erreichbar ⇒ Thema steht trotzdem da, ohne Meldungen und ohne Stand', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await newsFor(info, net('https://'), now)).toMatchObject({
      entries: [{ topic: 'Miami · Regierungschefs · Gipfel', items: [] }],
      updated: null,
    });
  });
  it('hört nicht mit ⇒ keine Themen (auch nicht aus dem Stream), Zustand für die Karte', async () => {
    ear.live = false;
    ear.state = 'off';
    ear.text = null;
    expect(await newsFor(info, net(), now)).toMatchObject({ entries: [], current: false, ear: 'off' });
  });
});
