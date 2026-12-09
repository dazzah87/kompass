// Notiz eines Termins aus Google/Outlook/iCloud als reiner Text: Google liefert die Beschreibung oft mit HTML
// (<br>, <a>, &amp;). Zeilenumbrüche bleiben, Tags fallen weg. Rein, gut testbar.
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", nbsp: ' ' };
export const NOTES_MAX = 1000;

export function plainNotes(raw: string | undefined): string {
  if (!raw) return '';
  const text = raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (_, e: string) => ENTITIES[e] ?? '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text.length > NOTES_MAX ? `${text.slice(0, NOTES_MAX - 1)}…` : text;
}

/** Ab dieser Länge zeigt das Termin-Fenster die Notiz breiter (weniger Zeilen, weniger Scrollen). */
export const LONG_NOTES = 160;
export const isLongNotes = (text: string): boolean => text.length >= LONG_NOTES;
