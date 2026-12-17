import { describe, expect, it } from 'vitest';
import { PROVIDER_HELP } from '../../shared/providers';
import { linkify } from './linkify';

describe('linkify', () => {
  it('macht Adressen klickbar, Rest bleibt Text', () => {
    expect(linkify('calendar.google.com im Browser öffnen')).toEqual([
      { text: 'calendar.google.com', href: 'https://calendar.google.com' },
      { text: ' im Browser öffnen' },
    ]);
  });
  it('Satzzeichen am Ende gehören nicht zur Adresse', () => {
    expect(linkify('siehe outlook.live.com.')).toEqual([
      { text: 'siehe ' },
      { text: 'outlook.live.com', href: 'https://outlook.live.com' },
      { text: '.' },
    ]);
  });
  it('lässt normale Wörter und Abkürzungen in Ruhe', () => {
    expect(linkify('z. B. Yahoo, Proton')).toEqual([{ text: 'z. B. Yahoo, Proton' }]);
  });
  it('findet die Adressen in den echten Hilfetexten', () => {
    const links = (k: keyof typeof PROVIDER_HELP) =>
      linkify(PROVIDER_HELP[k])
        .filter((p) => p.href)
        .map((p) => p.text);
    expect(links('google')).toEqual(['calendar.google.com']);
    expect(links('outlook')).toEqual(['outlook.live.com']);
    expect(links('ics')).toEqual([]); // „https://- oder webcal://-Link“ ist keine Adresse
  });
  it('Outlook-Anleitung nennt das Menü so, wie es in Outlook heißt', () => {
    expect(PROVIDER_HELP.outlook).toContain('Geteilte Kalender');
    expect(PROVIDER_HELP.outlook).not.toContain('Freigegebene');
  });
});
