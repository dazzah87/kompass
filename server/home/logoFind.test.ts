import { describe, expect, it } from 'vitest';
import { findLogo } from './logoFind';

describe('Senderlogo finden', () => {
  it('größtes App-Symbol vor Vorschaubild, relativ zur Seite', () => {
    const html = `<meta property="og:image" content="https://cdn.example.org/og.jpg"><link rel="apple-touch-icon" sizes="120x120" href="/a120.png"><link rel="apple-touch-icon" sizes="180x180" href="/a180.png">`;
    expect(findLogo(html, 'https://www.example.org/')).toBe('https://www.example.org/a180.png');
  });
  it('sonst Vorschaubild, sonst PNG-Symbol; http und Unsinn nie', () => {
    expect(findLogo('<meta content="/og.png" property="og:image">', 'https://x.example/')).toBe('https://x.example/og.png');
    expect(findLogo('<link rel="icon" href="/f.png?v=2">', 'https://x.example/')).toBe('https://x.example/f.png?v=2');
    expect(findLogo('<link rel="apple-touch-icon" href="http://x.example/a.png">', 'https://x.example/')).toBeNull();
    expect(findLogo('<p>nichts</p>', 'https://x.example/')).toBeNull();
  });
});
