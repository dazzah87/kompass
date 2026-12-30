const LEAD =
  /^((?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:[\uFE0F\u200D\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}])*)[ \t]+/u;

/** Symbol am Titelanfang („🛒 Wocheneinkauf“) abtrennen: [Symbol, Rest] oder null ohne Symbol.
 *  Die Kachel bindet das Symbol mit geschützter Leerstelle in einem eigenen Element ans erste Wort (sonst stünde es in
 *  schmalen Kacheln allein in der Zeile). Das Wort selbst bleibt frei: hinge die geschützte Leerstelle direkt im Text,
 *  wären Symbol und Wort für die Silbentrennung ein einziges Wort – es bräche hart („Wochenein / kauf“). */
export function splitSymbol(title: string): [string, string] | null {
  const m = LEAD.exec(title);
  return m ? [m[1]!, title.slice(m[0].length)] : null;
}

/** Titel ohne Symbol am Anfang: Die Startseite zeigt nur schlichte Zeichen (gespeichert bleibt der Titel, wie er ist) */
export const plainTitle = (title: string) => splitSymbol(title)?.[1] || title;
