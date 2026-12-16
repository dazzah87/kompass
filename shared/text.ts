// Texteingaben saeubern: unsichtbare Steuerzeichen und Schreibrichtungs-Tricks entfernen
// (z. B. U+202E dreht Text um -> Namen liessen sich optisch faelschen). Emoji-Folgen (ZWJ) bleiben.

// C0/C1-Steuerzeichen (ohne \t \n), DEL, Richtungszeichen LRM/RLM, Einbettungen/Overrides, Isolates
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

/**
 * Text bereinigen und kuerzen. Kein String -> ''. Einzeilig: Zeilenumbrueche/Tabs werden Leerzeichen.
 * Gekuerzt wird nach Zeichen (nicht UTF-16-Einheiten), damit kein Emoji halbiert wird.
 */
export function cleanText(v: unknown, max: number, multiline = false): string {
  if (typeof v !== 'string') return '';
  let s = v.replace(CONTROL, '');
  s = multiline ? s.replace(/\r\n?/g, '\n') : s.replace(/[\r\n\t]+/g, ' ');
  s = s.trim();
  const chars = [...s];
  return chars.length > max ? chars.slice(0, max).join('').trim() : s;
}

/** Klein, ohne Akzente, ß als ss: „Fußball“ findet „fussball“, „Ärzte“ findet „arzte“ (für Suchen) */
export const fold = (s: string) => s.toLocaleLowerCase('de').replace(/ß/g, 'ss').normalize('NFD').replace(/\p{M}/gu, '');

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** HTML/XML-Entities dekodieren (benannte Grundmenge und Nummern &#39; / &#x27;). Unbekannte oder ungültige bleiben als Text stehen. */
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,6});/gi, (m, e: string) => {
    if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? m;
    const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
  });
}
