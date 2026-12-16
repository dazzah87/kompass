import { describe, expect, it } from 'vitest';
import { cardSay, headStars, missingText, promotedText, rankSay, redeemedText, starsSay, timeSay } from './kidSay.ts';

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
    expect(starsSay(0)).toBe('null Sterne');
    expect(starsSay(12)).toBe('zwölf Sterne');
    expect(starsSay(1, true)).toBe('einen Stern');
  });
  it('Uhrzeit wie gesprochen', () => {
    expect(timeSay('07:30')).toBe('sieben Uhr dreißig');
    expect(timeSay('08:00')).toBe('acht Uhr');
    expect(timeSay('18:05')).toBe('achtzehn Uhr fünf');
  });
  it('Karte als ein Satz, ohne Zeichen', () => {
    expect(cardSay({ text: 'Zähne putzen', forAll: false, later: false })).toBe('Zähne putzen');
    expect(cardSay({ text: '10 Minuten lesen', forAll: false, later: false })).toBe('zehn Minuten lesen');
    expect(cardSay({ text: 'Tisch decken', time: '18:00', forAll: true, later: true })).toBe(
      'Tisch decken, um achtzehn Uhr, für alle, Stern gibt es ab morgen',
    );
  });
  it('Stufe', () => {
    expect(rankSay('Entdecker', 1, 'Forscher')).toBe('Du bist Entdecker. Noch ein Stern bis Forscher.');
  });
});

describe('headStars', () => {
  const c = { week: 3, total: 40, spendable: 2 };
  it('mit Belohnungen dieselbe Zahl wie im Laden, sonst alle (Stufen) bzw. die der Woche', () => {
    expect(headStars(c, { ranks: true, rewards: true })).toEqual({ n: 2, label: 'zum Einlösen', say: 'Du hast zwei Sterne zum Einlösen.' });
    expect(headStars(c, { ranks: true, rewards: false })).toEqual({ n: 40, label: null, say: 'Du hast vierzig Sterne.' });
    expect(headStars(c, { ranks: false, rewards: false })).toMatchObject({ n: 3, label: 'diese Woche' });
    expect(headStars(undefined, { ranks: false, rewards: true }).n).toBe(0);
  });
});
