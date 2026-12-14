import { describe, expect, it } from 'vitest';
import { formatDuration, isPlexId, isPlexKind, isPlexSort, normalizePlexUrl } from './plex';

describe('Plex: Adresse', () => {
  it('nimmt http(s)-Adressen mit Port, ohne Schrägstrich am Ende', () => {
    expect(normalizePlexUrl(' http://127.0.0.1:32400/ ')).toBe('http://127.0.0.1:32400');
    expect(normalizePlexUrl('https://plex.example.org')).toBe('https://plex.example.org');
  });
  it('lehnt anderes ab: andere Protokolle, Anmeldedaten, Pfad, Suche, Unsinn', () => {
    for (const bad of [
      'ftp://host',
      'file:///etc/passwd',
      'http://nutzer1:pw@host:32400',
      'http://host/web',
      'http://host?X-Plex-Token=x',
      'kein link',
      '',
      42,
      `http://${'a'.repeat(200)}`,
    ]) {
      expect(normalizePlexUrl(bad)).toBeNull();
    }
  });
});

describe('Plex: kleine Prüfungen', () => {
  it('Ids nur Ziffern, Arten nur die zwei Reiter, Reihenfolge nur new/title', () => {
    expect(isPlexId('123')).toBe(true);
    for (const bad of ['', '12a', '../1', '1/2', 12, '1234567890123']) expect(isPlexId(bad)).toBe(false);
    expect(['album', 'artist', 'playlist', 'track', 'movie'].map(isPlexKind)).toEqual([true, true, false, false, false]);
    expect(['new', 'title', 'addedAt:desc', ''].map(isPlexSort)).toEqual([true, true, false, false]);
  });
  it('Spieldauer', () => {
    expect(formatDuration(187_000)).toBe('3:07');
    expect(formatDuration(3_723_000)).toBe('1:02:03');
    expect(formatDuration(null)).toBe('');
  });
});
