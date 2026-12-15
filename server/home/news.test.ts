import { afterEach, describe, expect, it, vi } from 'vitest';
import { stationById } from '../../shared/home.ts';

const air = vi.hoisted(() => ({ title: 'G20-Gipfel hat in Miami begonnen' }));
vi.mock('./onAir.ts', () => ({ onAir: vi.fn(async () => ({ artist: null, title: air.title })) }));
const ear = vi.hoisted(() => ({ live: false, text: null as string | null }));
vi.mock('./listen.ts', () => ({ hearing: vi.fn(() => ({ ...ear })) }));
const { newsFor, resetNews } = await import('./news.ts');
const { parseRss, parseTagesschau } = await import('./newsSources.ts');

const info = stationById('info')!;
const now = Date.parse('2026-12-14T20:10:00Z'); // zwischen zwei Nachrichtenblöcken (die laufen :00, :20, :40)
afterEach(() => {
  resetNews();
  vi.restoreAllMocks();
  air.title = 'G20-Gipfel hat in Miami begonnen';
  ear.live = false;
  ear.text = null;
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
      title: 'Schuldenbremse: Land plant Kredite',
      firstSentence: 'Die Neuverschuldung soll steigen.',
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
  it('Thema aus dem Radio mit passenden Meldungen; Quellen höchstens alle 3 min', async () => {
    const get = net();
    const res = await newsFor(info, get, now);
    expect(res.current).toBe(true);
    expect(res.entries.map((x) => [x.topic, x.items.map((n) => n.title)])).toEqual([
      ['G20-Gipfel hat in Miami begonnen', ['G20-Treffen in Miami eröffnet']],
    ]);
    expect(res.updated).toBe('2026-12-14T20:10:00.000Z');
    const calls = get.mock.calls.length;
    expect(calls).toBe(5); // rbb24, tagesschau RSS, Nachrichten, Berlin/Brandenburg, Suche
    await newsFor(info, get, now + 60_000);
    expect(get).toHaveBeenCalledTimes(calls);
  });
  it('Themenwechsel: neues oben, altes bleibt mit seinen Meldungen; Musik/Werbung ⇒ kein Eintrag, nichts „läuft gerade“', async () => {
    await newsFor(info, net(), now);
    air.title = 'Brandenburgs Neuverschuldung zu hoch';
    const res = await newsFor(info, net(), now + 60_000);
    expect(res.entries.map((x) => [x.topic, x.items.map((n) => n.title)])).toEqual([
      ['Brandenburgs Neuverschuldung zu hoch', ['Schuldenbremse: Land plant Kredite']], // aus der Suche
      ['G20-Gipfel hat in Miami begonnen', ['G20-Treffen in Miami eröffnet']],
    ]);
    air.title = 'Werbung';
    const ad = await newsFor(info, net(), now + 120_000);
    expect(ad.current).toBe(false);
    expect(ad.entries).toHaveLength(2);
  });
  it('Thema ohne Treffer wird weiter gesucht und bekommt seine Meldung später', async () => {
    air.title = 'Brandenburgs Neuverschuldung zu hoch';
    const none = vi.fn(async (url: string) =>
      url.includes('/search/') ? JSON.stringify({ searchResults: [] }) : url.includes('rbb24') ? RBB : TS,
    );
    expect((await newsFor(info, none, now)).entries[0]!.items).toEqual([]);
    air.title = 'Werbung';
    const later = await newsFor(info, net(), now + 200_000);
    expect(later.entries[0]!.items.map((n) => n.title)).toEqual(['Schuldenbremse: Land plant Kredite']);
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
      entries: [{ topic: 'G20-Gipfel hat in Miami begonnen', items: [] }],
      updated: null,
    });
  });

  it('Nachrichtenblock: Stream nennt noch das alte Thema ⇒ oben „Nachrichten“ mit den neuesten Meldungen, danach wieder Themen', async () => {
    await newsFor(info, net(), now);
    const at = now + 10 * 60_000 + 30_000; // 20:20:30
    const block = await newsFor(info, net(), at);
    expect(block.current).toBe(true);
    expect(block.entries.map((x) => [x.topic, x.items.map((n) => n.title)])).toEqual([
      ['Nachrichten', ['Landtag beschließt Haushalt', 'Westendbrücke: Teile werden eingehoben']], // neueste zuerst, ohne Doppelte
      ['G20-Gipfel hat in Miami begonnen', ['G20-Treffen in Miami eröffnet']],
    ]);
    air.title = 'Senat streitet über Wohnungsbau';
    const after = await newsFor(info, net(), at + 5 * 60_000);
    expect(after.entries.map((x) => [x.topic, x.items.length])).toEqual([
      ['Senat streitet über Wohnungsbau', 0],
      ['Nachrichten', 2],
      ['G20-Gipfel hat in Miami begonnen', 1],
    ]);
  });
  it('Stream sagt „Nachrichten“ ⇒ Nachrichtenblock auch außerhalb der Uhrzeit; Werbung zur Nachrichtenzeit nicht', async () => {
    air.title = 'Nachrichten';
    expect((await newsFor(info, net(), now)).entries.map((x) => x.topic)).toEqual(['Nachrichten']);
    resetNews();
    air.title = 'Werbung';
    expect(await newsFor(info, net(), now + 10 * 60_000)).toMatchObject({ entries: [], current: false });
  });

  it('Mithören: Thema aus dem Gehörten statt aus dem Stream, mit passender Meldung; Gehörtes ohne Meldung fällt später weg', async () => {
    ear.live = true;
    ear.text = 'Im Landtag in Potsdam geht es heute um den Haushalt. Der Landtag will die Neuverschuldung erhöhen.';
    const res = await newsFor(info, net(), now);
    expect(res).toMatchObject({ listening: true, current: true });
    expect(res.entries.map((x) => [x.topic, x.heard, x.items.map((n) => n.title)])).toEqual([
      ['Landtag · Neuverschuldung · Haushalt', true, ['Landtag beschließt Haushalt']],
    ]);
    ear.text = 'Die Wetterfrösche melden Glatteis. Glatteis gibt es vor allem in der Uckermark.';
    const next = await newsFor(info, net(), now + 20_000);
    expect(next.entries.map((x) => x.topic)).toEqual(['Glatteis · Wetterfrösche · Uckermark', 'Landtag · Neuverschuldung · Haushalt']);
    ear.text = 'Musik zum Wochenende.';
    const later = await newsFor(info, net(), now + 240_000);
    expect(later.current).toBe(false);
    expect(later.entries.map((x) => x.topic)).toEqual(['Glatteis · Wetterfrösche · Uckermark', 'Landtag · Neuverschuldung · Haushalt']);
    ear.text = 'Senat streitet über Wohnungsbau und Mieten.';
    const after = await newsFor(info, net(), now + 260_000);
    expect(after.entries.map((x) => x.topic)).toEqual(['Wohnungsbau · Mieten · Senat', 'Landtag · Neuverschuldung · Haushalt']);
  });
});
