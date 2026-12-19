import { describe, expect, it } from 'vitest';
import { IMMUTABLE, REVALIDATE, staticCacheControl } from './cacheHeaders.ts';

describe('Zwischenspeicher der Oberfläche', () => {
  it('Dateien mit Prüfwert im Namen ewig, alles mit festem Namen immer nachfragen', () => {
    expect(staticCacheControl('/assets/index-C6sINDSY.js')).toBe(IMMUTABLE);
    expect(staticCacheControl('/assets/index-B9fmFvoj.css')).toBe(IMMUTABLE);
    for (const p of [
      '/',
      '/index.html',
      '/sw.js',
      '/push-sw.js',
      '/manifest.webmanifest',
      '/icon.svg',
      '/apple-touch-icon.png',
      '/icon-192.png',
      '/kalender',
    ]) {
      expect(staticCacheControl(p)).toBe(REVALIDATE);
    }
  });
});
