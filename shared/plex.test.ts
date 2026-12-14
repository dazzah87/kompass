import { describe, expect, it } from 'vitest';
import { normalizePlexUrl, parsePlexSessions, PLEX_MAX } from './plex';

const track = (n: number, extra: Record<string, unknown> = {}) => ({
  type: 'track', sessionKey: String(n), ratingKey: String(100 + n), title: `Lied ${n}`, grandparentTitle: 'Band', parentTitle: 'Album',
  parentThumb: `/library/metadata/${50 + n}/thumb/1700000000`, Player: { title: `Gerät ${n}`, product: 'Plexamp', state: 'playing' }, ...extra,
});

describe('Plex: Adresse', () => {
  it('nimmt http(s)-Adressen mit Port, ohne Schrägstrich am Ende', () => {
    expect(normalizePlexUrl(' http://127.0.0.1:32400/ ')).toBe('http://127.0.0.1:32400');
    expect(normalizePlexUrl('https://plex.example.org')).toBe('https://plex.example.org');
  });
  it('lehnt anderes ab: andere Protokolle, Anmeldedaten, Pfad, Suche, Unsinn', () => {
    for (const bad of ['ftp://host', 'file:///etc/passwd', 'http://nutzer1:pw@host:32400', 'http://host/web', 'http://host?X-Plex-Token=x', 'kein link', '', 42, `http://${'a'.repeat(200)}`]) {
      expect(normalizePlexUrl(bad)).toBeNull();
    }
  });
});

describe('Plex: was läuft gerade', () => {
  it('liest Musikstücke mit Interpret, Album, Gerät und Cover-Schlüssel; Filme fallen weg', () => {
    const r = parsePlexSessions({ MediaContainer: { Metadata: [track(1), { type: 'movie', title: 'Film', Player: { title: 'TV' } }] } });
    expect(r.now).toEqual([{ key: '1', title: 'Lied 1', artist: 'Band', album: 'Album', player: 'Gerät 1', playing: true, cover: 'c101' }]);
    expect(r.thumbs.get('c101')).toBe('/library/metadata/51/thumb/1700000000');
  });
  it('spielende zuerst, pausierte danach, höchstens PLEX_MAX', () => {
    const list = [track(1, { Player: { title: 'A', state: 'paused' } }), track(2), track(3), track(4)];
    const r = parsePlexSessions({ MediaContainer: { Metadata: list } });
    expect(r.now).toHaveLength(PLEX_MAX);
    expect(r.now.map((t) => t.playing)).toEqual([true, true, true]);
    expect(parsePlexSessions({ MediaContainer: { Metadata: [track(1, { Player: { state: 'paused', product: 'Plexamp' } })] } }).now[0]).toMatchObject({ playing: false, player: 'Plexamp' });
  });
  it('Interpret eines Sampler-Titels (originalTitle) geht vor „Verschiedene Interpreten“', () => {
    expect(parsePlexSessions({ MediaContainer: { Metadata: [track(1, { originalTitle: 'Sängerin', grandparentTitle: 'Verschiedene Interpreten' })] } }).now[0]!.artist).toBe('Sängerin');
  });
  it('Cover nur aus der eigenen Bibliothek – fremde Adressen bekommen kein Bild', () => {
    const r = parsePlexSessions({ MediaContainer: { Metadata: [track(1, { parentThumb: 'http://169.254.169.254/latest', thumb: '/../etc/passwd' })] } });
    expect(r.now[0]!.cover).toBeNull();
    expect(r.thumbs.size).toBe(0);
  });
  it('leere oder kaputte Antworten ⇒ nichts; Texte werden gekürzt', () => {
    for (const body of [null, {}, { MediaContainer: {} }, { MediaContainer: { Metadata: 'x' } }, { MediaContainer: { Metadata: [null, { type: 'track' }] } }]) {
      expect(parsePlexSessions(body).now).toEqual([]);
    }
    expect(parsePlexSessions({ MediaContainer: { Metadata: [track(1, { title: 'x'.repeat(500) })] } }).now[0]!.title).toHaveLength(120);
  });
});
