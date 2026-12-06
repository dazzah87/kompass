import { describe, expect, it } from 'vitest';
import { missingText, promotedText, redeemedText } from './kidSay.ts';

describe('Vorlesen für Kinder', () => {
  it('Stufe, Einlösen, noch zu teuer – in ganzen Sätzen, Einzahl richtig', () => {
    expect(promotedText('Entdecker')).toBe('Neue Stufe! Du bist jetzt Entdecker. Du hast fleißig Sterne gesammelt.');
    expect(redeemedText('Eis essen')).toBe('Eis essen eingelöst. Sag den Eltern Bescheid!');
    expect(missingText('Eis essen', 1)).toBe('Für Eis essen brauchst du noch einen Stern.');
    expect(missingText('Eis essen', 5)).toBe('Für Eis essen brauchst du noch 5 Sterne.');
  });
});
