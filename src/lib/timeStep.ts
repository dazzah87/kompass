// Stufen für useNow (src/hooks/time.ts): Zeitpunkte mit gleicher Stufe zeichnen die Ansicht nicht neu.

/** Tag und Stunde (Ortszeit): reicht für Design „Auto“ nach Uhrzeit und den Tageswechsel um Mitternacht */
export const hourStep = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()} ${d.getHours()}`;
