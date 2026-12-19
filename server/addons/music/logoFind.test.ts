import { describe, expect, it } from 'vitest';
import { findLogo, findManifest, manifestLogo } from './logoFind';

const url = (p: ReturnType<typeof findLogo>) => p?.url ?? null;

describe('Senderlogo finden', () => {
  it('größtes Symbol vor Vorschaubild, relativ zur Seite', () => {
    const html = `<meta property="og:image" content="https://cdn.example.org/og.jpg"><link rel="apple-touch-icon" sizes="120x120" href="/a120.png"><link rel="apple-touch-icon" sizes="180x180" href="/a180.png">`;
    expect(findLogo(html, 'https://www.example.org/')).toEqual({ url: 'https://www.example.org/a180.png', size: 180 });
  });
  it('großes PNG-Symbol schlägt kleineres App-Symbol (sonst unscharf im Player)', () => {
    const html = `<link rel="apple-touch-icon" href="/a.png"><link rel="icon" type="image/png" sizes="512x512" href="/i512.png"><link rel="icon" sizes="32x32" href="/i32.png">`;
    expect(findLogo(html, 'https://x.example/')).toEqual({ url: 'https://x.example/i512.png', size: 512 });
  });
  it('sonst Vorschaubild, sonst PNG-Symbol; http und Unsinn nie', () => {
    expect(url(findLogo('<meta content="/og.png" property="og:image">', 'https://x.example/'))).toBe('https://x.example/og.png');
    expect(url(findLogo('<link rel="icon" href="/f.png?v=2">', 'https://x.example/'))).toBe('https://x.example/f.png?v=2');
    expect(findLogo('<link rel="apple-touch-icon" href="http://x.example/a.png">', 'https://x.example/')).toBeNull();
    expect(findLogo('<p>nichts</p>', 'https://x.example/')).toBeNull();
  });
  it('Manifest: Adresse finden und größtes PNG wählen, Masken und Fremdformate nie', () => {
    expect(findManifest('<link rel="manifest" href="/site.webmanifest">', 'https://x.example/radio/')).toBe(
      'https://x.example/site.webmanifest',
    );
    expect(findManifest('<link rel="icon" href="/f.png">', 'https://x.example/')).toBeNull();
    const m = {
      icons: [
        { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icon-1024.png', sizes: '1024x1024', type: 'image/png', purpose: 'monochrome' },
        { src: 'icon.svg', sizes: '2048x2048', type: 'image/svg+xml' },
        { src: '/icon-512.png', sizes: '512x512' },
        { src: 'http://x.example/icon-999.png', sizes: '999x999' },
      ],
    };
    expect(manifestLogo(m, 'https://x.example/app/site.webmanifest')).toEqual({ url: 'https://x.example/icon-512.png', size: 512 });
    expect(manifestLogo({ icons: 'nein' }, 'https://x.example/')).toBeNull();
    expect(manifestLogo(null, 'https://x.example/')).toBeNull();
  });
});
