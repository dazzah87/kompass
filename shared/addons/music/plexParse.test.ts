import { describe, expect, it } from 'vitest';
import { musicSection, parseItems, parseSearch, parseTracks } from './plexParse';

const mc = (Metadata: unknown[]) => ({ MediaContainer: { Metadata } });
const tr = (n: number, extra: Record<string, unknown> = {}) => ({
  type: 'track',
  ratingKey: String(n),
  title: `Lied ${n}`,
  grandparentTitle: 'Band',
  parentTitle: 'Album',
  parentRatingKey: '40',
  grandparentRatingKey: '30',
  duration: 187000,
  parentThumb: '/library/metadata/40/thumb/1700000000',
  Media: [{ Part: [{ key: `/library/parts/${n}/1700000000/file.flac`, container: 'flac' }] }],
  ...extra,
});

describe('Plex-Antworten: Kacheln', () => {
  it('Alben mit Interpret und Jahr, Interpreten; Wiedergabelisten fallen weg; Cover-Schlüssel ⇒ Bildpfad', () => {
    const r = parseItems(
      mc([
        { type: 'album', ratingKey: '40', title: 'Album', parentTitle: 'Band', year: 2020, thumb: '/library/metadata/40/thumb/1700000000' },
        { type: 'artist', ratingKey: '30', title: 'Band', thumb: '/library/metadata/30/thumb/1' },
        { type: 'playlist', ratingKey: '7', title: 'Party', playlistType: 'audio', leafCount: 12, composite: '/playlists/7/composite/1' },
        { type: 'movie', ratingKey: '9', title: 'Film' },
      ]),
    );
    expect(r.items.map((i) => [i.kind, i.id, i.title, i.sub])).toEqual([
      ['album', '40', 'Album', 'Band · 2020'],
      ['artist', '30', 'Band', null],
    ]);
    expect(r.thumbs.get(r.items[0]!.cover!)).toBe('/library/metadata/40/thumb/1700000000');
  });
  it('Gegenprobe: fremde Bildadressen und kaputte Ids fallen weg', () => {
    const r = parseItems(
      mc([
        { type: 'album', ratingKey: '1', title: 'A', thumb: 'http://169.254.169.254/latest' },
        { type: 'album', ratingKey: '2', title: 'B', thumb: '/library/metadata/2/thumb/../../etc' },
        { type: 'album', ratingKey: '../3', title: 'C' },
        null,
        'x',
      ]),
    );
    expect(r.items.map((i) => [i.title, i.cover])).toEqual([
      ['A', null],
      ['B', null],
    ]);
    expect(r.thumbs.size).toBe(0);
    for (const body of [null, {}, { MediaContainer: { Metadata: 'x' } }]) expect(parseItems(body).items).toEqual([]);
  });
});

describe('Plex-Antworten: Titel', () => {
  it('Titel mit Dauer und Dateipfad; Sampler-Interpret geht vor; Format, das nicht spielt, ⇒ playable false ohne Pfad', () => {
    const r = parseTracks(
      mc([
        tr(1),
        tr(2, { originalTitle: 'Sängerin', grandparentTitle: 'Verschiedene' }),
        tr(3, { Media: [{ Part: [{ key: '/library/parts/3/1/file.ogg', container: 'ogg' }] }] }),
      ]),
    );
    expect(r.tracks.map((t) => [t.id, t.artist, t.playable, t.duration])).toEqual([
      ['1', 'Band', true, 187000],
      ['2', 'Sängerin', true, 187000],
      ['3', 'Band', false, 187000],
    ]);
    expect(r.parts.get('1')).toBe('/library/parts/1/1700000000/file.flac');
    expect(r.parts.has('3')).toBe(false);
  });
  it('Gegenprobe: Dateipfad außerhalb /library/parts wird nie gemerkt', () => {
    const r = parseTracks(
      mc([
        tr(1, { Media: [{ Part: [{ key: '/:/prefs?x=1', container: 'mp3' }] }] }),
        tr(2, { Media: [{ Part: [{ key: 'http://evil/file.mp3', container: 'mp3' }] }] }),
      ]),
    );
    expect(r.tracks.map((t) => t.playable)).toEqual([false, false]);
    expect(r.parts.size).toBe(0);
  });
  it('Album und Interpret zum Öffnen: Gastsänger zählen zur Band, Sampler-Interpret nicht; kaputte Ids fallen weg', () => {
    const r = parseTracks(
      mc([
        tr(1),
        tr(2, { originalTitle: 'Band feat. Sängerin' }),
        tr(3, { originalTitle: 'Sängerin', grandparentTitle: 'Verschiedene' }),
        tr(4, { parentRatingKey: '../4', grandparentRatingKey: undefined }),
      ]),
    );
    expect(r.tracks.map((t) => [t.artistId, t.albumId])).toEqual([
      ['30', '40'],
      ['30', '40'],
      [null, '40'],
      [null, null],
    ]);
  });
  it('Texte werden gekürzt', () => {
    expect(parseTracks(mc([tr(1, { title: 'x'.repeat(500) })])).tracks[0]!.title).toHaveLength(120);
  });
});

describe('Plex-Antworten: Suche und Bibliothek', () => {
  it('Suche: Interpreten vor Alben, Titel getrennt', () => {
    const r = parseSearch({
      MediaContainer: {
        Hub: [
          { type: 'track', Metadata: [tr(1)] },
          { type: 'album', Metadata: [{ type: 'album', ratingKey: '40', title: 'Album' }] },
          { type: 'artist', Metadata: [{ type: 'artist', ratingKey: '30', title: 'Band' }] },
        ],
      },
    });
    expect(r.items.map((i) => i.kind)).toEqual(['artist', 'album']);
    expect(r.tracks.map((t) => t.id)).toEqual(['1']);
  });
  it('Musikbibliothek: erste der Art „artist“', () => {
    expect(
      musicSection({
        MediaContainer: {
          Directory: [
            { type: 'movie', key: '1' },
            { type: 'artist', key: '4' },
          ],
        },
      }),
    ).toBe('4');
    expect(musicSection({ MediaContainer: { Directory: [{ type: 'movie', key: '1' }] } })).toBeNull();
  });
});
