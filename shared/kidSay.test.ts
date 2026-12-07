import { describe, expect, it } from 'vitest';
import { cardSay, missingText, promotedText, rankSay, redeemedText, starsSay, timeSay } from './kidSay.ts';

describe('Vorlesen für Kinder', () => {
  it('Stufe, Einlösen, noch zu teuer – in ganzen Sätzen, Einzahl richtig', () => {
    expect(promotedText('Entdecker')).toBe('Neue Stufe! Du bist jetzt Entdecker. Du hast fleißig Sterne gesammelt.');
    expect(redeemedText('Eis essen')).toBe('Eis essen eingelöst. Sag den Eltern Bescheid!');
    expect(missingText('Eis essen', 1)).toBe('Für Eis essen brauchst du noch einen Stern.');
    expect(missingText('Eis essen', 5)).toBe('Für Eis essen brauchst du noch 5 Sterne.');
  });
});

describe('VoiceOver in „Mein Tag“', () => {
  it('Sterne in Worten, Einzahl richtig', () => {
    expect(starsSay(1)).toBe('ein Stern');
    expect(starsSay(0)).toBe('0 Sterne');
    expect(starsSay(12)).toBe('12 Sterne');
    expect(starsSay(1, true)).toBe('einen Stern');
  });
  it('Uhrzeit wie gesprochen', () => {
    expect(timeSay('07:30')).toBe('7 Uhr 30');
    expect(timeSay('08:00')).toBe('8 Uhr');
    expect(timeSay('18:05')).toBe('18 Uhr 5');
  });
  it('Karte als ein Satz, ohne Zeichen', () => {
    expect(cardSay({ text: 'Zähne putzen', forAll: false, later: false })).toBe('Zähne putzen');
    expect(cardSay({ text: 'Tisch decken', time: '18:00', forAll: true, later: true })).toBe('Tisch decken, um 18 Uhr, für alle, Stern gibt es ab morgen');
  });
  it('Stufe', () => {
    expect(rankSay('Entdecker', 1, 'Forscher')).toBe('Du bist Entdecker. Noch ein Stern bis Forscher.');
  });
});
