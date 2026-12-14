import { afterEach, describe, expect, it, vi } from 'vitest';
import { stationById } from '../../shared/home.ts';

const air = vi.hoisted(() => ({ title: 'G20-Gipfel hat in Miami begonnen' }));
vi.mock('./onAir.ts', () => ({ onAir: vi.fn(async () => ({ artist: null, title: air.title })) }));
const { newsFor, resetNews } = await import('./news.ts');
const { parseRss, parseTagesschau } = await import('./newsSources.ts');

const info = stationById('info')!;
const now = Date.parse('2026-12-14T20:00:00Z');
afterEach(() => {
  resetNews();
  vi.restoreAllMocks();
  air.title = 'G20-Gipfel hat in Miami begonnen';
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

describe('Kurzmeldungen: Abruf', () => {
  it('alle Quellen zusammen, neueste oben, Thema markiert; je Quelle höchstens alle 3 min', async () => {
    const get = net();
    const res = await newsFor(info, get, now);
    expect(res.items.map((x) => [x.title, x.hit])).toEqual([
      ['Landtag beschließt Haushalt', false],
      ['Westendbrücke: Teile werden eingehoben', false],
      ['G20-Treffen in Miami eröffnet', true],
      ['Schuldenbremse: Land plant Kredite', false], // Suche lieferte sie, passt aber nicht zu G20
    ]);
    expect(res.updated).toBe('2026-12-14T20:00:00.000Z');
    const calls = get.mock.calls.length;
    expect(calls).toBe(5); // rbb24, tagesschau RSS, Nachrichten, Berlin/Brandenburg, Suche
    await newsFor(info, get, now + 60_000);
    expect(get).toHaveBeenCalledTimes(calls);
    await newsFor(info, get, now + 181_000);
    expect(get).toHaveBeenCalledTimes(calls * 2);
  });
  it('Thema „Neuverschuldung“: Suche findet die Meldung, auch ohne das Wort in der Überschrift', async () => {
    air.title = 'Brandenburgs Neuverschuldung zu hoch';
    const get = net();
    const res = await newsFor(info, get, Date.parse('2026-12-14T22:20:00Z'));
    expect(get.mock.calls.some(([u]) => u.includes('/search/?searchText=Neuverschuldung'))).toBe(true);
    // gefunden: ein Stichwort reicht; dieselbe Wortlage ohne Suche (Landtag, nur im Kurztext) zählt nicht
    expect(res.items.filter((x) => x.hit).map((x) => x.title)).toEqual(['Schuldenbremse: Land plant Kredite']);
  });
  it('Quelle gestört ⇒ ihr letzter Stand bleibt stehen, Log einmal, neuer Versuch nach 30 s', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await newsFor(info, net(), now);
    const broken = net('rbb24');
    const res = await newsFor(info, broken, now + 181_000);
    expect(res.items.some((x) => x.source === 'rbb24')).toBe(true); // alter Stand von rbb24
    expect(res.updated).toBe(new Date(now + 181_000).toISOString()); // die anderen kamen frisch
    await newsFor(info, broken, now + 191_000);
    expect(broken.mock.calls.filter(([u]) => u.includes('rbb24'))).toHaveLength(1);
    await newsFor(info, broken, now + 212_000);
    expect(broken.mock.calls.filter(([u]) => u.includes('rbb24'))).toHaveLength(2);
    expect(warn).toHaveBeenCalledTimes(1);
  });
  it('kaputte Antwort zählt wie ein Ausfall (keine Fehlerseite, alter Stand bleibt)', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await newsFor(info, net(), now);
    const garbled = vi.fn(async (url: string) => (url.includes('/api2u/') ? '{kaputt' : url.includes('rbb24') ? RBB : TS));
    const res = await newsFor(info, garbled, now + 181_000);
    expect(res.items.some((x) => x.title === 'Landtag beschließt Haushalt')).toBe(true);
    // Fehlerseite mit Status 200 (kein einziger Eintrag) ⇒ ebenso: rbb24 behält seinen Stand
    const html = vi.fn(async (url: string) => (url.includes('rbb24') ? '<html>Bitte zustimmen</html>' : TS));
    const res2 = await newsFor(info, html, now + 400_000);
    expect(res2.items.some((x) => x.source === 'rbb24')).toBe(true);
  });
  it('nichts erreichbar ⇒ leere Liste und kein Stand; alter Stand höchstens 30 min', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await newsFor(info, net('https://'), now)).toMatchObject({ items: [], updated: null });
    resetNews();
    await newsFor(info, net(), now);
    const late = await newsFor(info, net('https://'), now + 31 * 60_000);
    expect(late).toMatchObject({ items: [], updated: null });
  });
});
