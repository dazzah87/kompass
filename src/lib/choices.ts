// Zahlen-Einstellungen als Auswahl (am iPad das Drehrad) statt Zahlenfeld mit Tastatur: „nach 5 Minuten“, „nach 3 Tagen“.
export type Choice = [value: number, label: string];

/** Übliche Werte plus der gespeicherte, falls er nicht dabei ist (früher frei eingetippt) */
function withCurrent(usual: number[], current: number, label: (n: number) => string): Choice[] {
  return [...new Set([...usual, current])].sort((a, b) => a - b).map((n) => [n, label(n)]);
}

/** Minuten ohne Berührung bis zur Rückkehr; 0 = nie */
export const idleChoices = (current: number) =>
  withCurrent([0, 1, 2, 5, 10, 15, 30, 60], current, (n) => (n === 0 ? 'nie' : n === 1 ? 'nach 1 Minute' : `nach ${n} Minuten`));

/** Tage, die Erledigtes stehen bleibt; 0 = bis zum nächsten Tag */
export const keepChoices = (current: number) =>
  withCurrent([0, 3, 7, 14, 30, 60], current, (n) => (n === 0 ? 'am nächsten Tag' : n === 1 ? 'nach 1 Tag' : `nach ${n} Tagen`));
