import { afterEach, describe, expect, it, vi } from 'vitest';
import { stationById } from '../../shared/home.ts';

vi.mock('./onAir.ts', () => ({ onAir: vi.fn(async () => ({ artist: null, title: 'G20-Gipfel hat in Miami begonnen' })) }));
const { newsFor, parseRss, resetNews } = await import('./news.ts');

const info = stationById('info')!;
const now = Date.parse('2026-12-14T20:00:00Z');
afterEach(() => {
  resetNews();
  vi.restoreAllMocks();
});

const rss = (items: string) => `<?xml version="1.0"?><rss version="2.0"><channel><title>Feed</title>${items}</channel></rss>`;
const RBB = rss(`
  <item><title>Westendbr&#252;cke: Teile werden eingehoben</title><link>https://example.org/a</link><description></description><pubDate>Mon, 14 Dec 2026 19:30:00 +0100</pubDate></item>
  <item><title></title><description>ohne Überschrift</description></item>`);
const TS = rss(`
  <item><title><![CDATA[G20-Treffen in Miami eröffnet]]></title><description><![CDATA[<p>Die Staats- &amp; Regierungschefs beraten.</p>]]></description><pubDate>Mon, 14 Dec 2026 18:00:00 +0100</pubDate></item>`);

describe('Kurzmeldungen: Feed lesen', () => {
  it('Überschrift, Kurztext ohne HTML, Zeit; leere Überschrift fällt weg', () => {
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
  });
  it('lange Texte werden gekürzt, kein Link wird übernommen', () => {
    const [item] = parseRss(rss(`<item><title>T</title><description>${'x'.repeat(900)}</description></item>`), 's');
    expect(item!.text).toHaveLength(400);
    const [open] = parseRss(rss(`<item><title>T</title><description>${'<'.repeat(200_000)}</description></item>`), 's');
    expect(open!.text!.length).toBeLessThanOrEqual(400); // offene Klammern ohne Ende: gekürzt, bevor HTML entfernt wird
    expect(JSON.stringify(parseRss(RBB, 'rbb24'))).not.toContain('example.org');
  });
});

describe('Kurzmeldungen: Abruf', () => {
  it('passende Meldung zuerst; Feeds höchstens alle 3 min', async () => {
    const get = vi.fn(async (url: string) => (url.includes('rbb24') ? RBB : TS));
    const res = await newsFor(info, get, now);
    expect(res.topic).toBe('G20-Gipfel hat in Miami begonnen');
    expect(res.items.map((x) => [x.source, x.hit])).toEqual([
      ['tagesschau', true],
      ['rbb24', false],
    ]);
    await newsFor(info, get, now + 60_000);
    expect(get).toHaveBeenCalledTimes(2);
    await newsFor(info, get, now + 181_000);
    expect(get).toHaveBeenCalledTimes(4);
  });
  it('ein Feed gestört ⇒ die anderen Meldungen kommen trotzdem, Log einmal, neuer Versuch nach 30 s', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const get = vi.fn(async (url: string) => {
      if (url.includes('rbb24')) throw new Error('HTTP 503');
      return TS;
    });
    expect((await newsFor(info, get, now)).items).toHaveLength(1);
    await newsFor(info, get, now + 10_000);
    expect(get).toHaveBeenCalledTimes(2);
    await newsFor(info, get, now + 31_000);
    expect(get.mock.calls.filter(([u]) => u.includes('rbb24'))).toHaveLength(2);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
