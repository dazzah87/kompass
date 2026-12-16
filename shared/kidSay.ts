import type { StarCount } from './todo-types.ts';
import { numberWord, spellNumbers, timeWords } from './numberWords.ts';

// Was „Mein Tag“ dem Kind vorliest (rein): für Kinder, die noch nicht lesen – jede wichtige Rückmeldung auch hörbar.
// Lob gilt dem Tun („du hast drangedacht“), nicht der Person (Gunderson/Dweck 2013, Child Development).

/** Neue Stufe erreicht */
export const promotedText = (rank: string) => `Neue Stufe! Du bist jetzt ${rank}. Du hast fleißig Sterne gesammelt.`;

/** Belohnung eingelöst */
export const redeemedText = (title: string) => `${title} eingelöst. Sag den Eltern Bescheid!`;

/** Belohnung noch zu teuer */
export const missingText = (title: string, missing: number) =>
  `Für ${title} brauchst du noch ${missing === 1 ? 'einen Stern' : `${missing} Sterne`}.`;

/** Letzte offene Aufgabe abgehakt – Lob fürs Drandenken, kein Extra-Stern */
export const allDoneText = (name: string) => `Geschafft, ${name}! Du hast heute an alles gedacht.`;

/** Abhaken hat nicht geklappt (kein Netz, Server weg) – nicht still zurückspringen */
export const KID_RETRY = 'Das hat gerade nicht geklappt. Tipp bitte gleich noch einmal.';

// Für VoiceOver: ganze, kurze Sätze statt Zeichen („⭐“ würde als „weißer mittelgroßer Stern“ gelesen)

/** „ein Stern“ / „fünf Sterne“; acc = „Du hast einen Stern“ (Zahlen als Wörter, siehe numberWords.ts) */
export const starsSay = (n: number, acc = false) => (n === 1 ? (acc ? 'einen Stern' : 'ein Stern') : `${numberWord(n)} Sterne`);

/** Uhrzeit wie gesprochen: „07:30“ → „sieben Uhr dreißig“ */
export const timeSay = timeWords;

/** Aufgaben-Karte in „Mein Tag“ (ob erledigt, sagt VoiceOver selbst über den Schalter-Zustand) */
/** goal = Kind mit Wochenziel statt Sternen: „zählt ab morgen“ */
export function cardSay(c: { text: string; time?: string; forAll: boolean; later: boolean; goal?: boolean }): string {
  return [
    spellNumbers(c.text),
    c.time && `um ${timeSay(c.time)}`,
    c.forAll && 'für alle',
    c.later && (c.goal ? 'zählt ab morgen' : 'Stern gibt es ab morgen'),
  ]
    .filter(Boolean)
    .join(', ');
}

/** Stufe: „Du bist Entdecker. Noch fünf Sterne bis Forscher.“ */
export const rankSay = (rank: string, toNext: number, next: string) => `Du bist ${rank}. Noch ${starsSay(toNext)} bis ${next}.`;

/** Die eine Sternzahl oben in „Mein Tag“: mit Belohnungen die zum Einlösen (wie im Laden), sonst mit Stufen alle,
 *  sonst die der Woche – Kinder sollen nie zwei verschiedene Zahlen für „meine Sterne“ sehen. */
export function headStars(
  c: Pick<StarCount, 'week' | 'total' | 'spendable'> | undefined,
  o: { ranks: boolean; rewards: boolean },
): { n: number; label: string | null; say: string } {
  const [n, label] = o.rewards ? [c?.spendable ?? 0, 'zum Einlösen'] : o.ranks ? [c?.total ?? 0, null] : [c?.week ?? 0, 'diese Woche'];
  return { n, label, say: `Du hast ${starsSay(n, true)}${label ? ` ${label}` : ''}.` };
}
