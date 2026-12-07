// Was „Mein Tag“ dem Kind vorliest (rein): für Kinder, die noch nicht lesen – jede wichtige Rückmeldung auch hörbar.
// Lob gilt dem Tun („du hast drangedacht“), nicht der Person (Gunderson/Dweck 2013, Child Development).

/** Neue Stufe erreicht */
export const promotedText = (rank: string) => `Neue Stufe! Du bist jetzt ${rank}. Du hast fleißig Sterne gesammelt.`;

/** Belohnung eingelöst */
export const redeemedText = (title: string) => `${title} eingelöst. Sag den Eltern Bescheid!`;

/** Belohnung noch zu teuer */
export const missingText = (title: string, missing: number) =>
  `Für ${title} brauchst du noch ${missing === 1 ? 'einen Stern' : `${missing} Sterne`}.`;

/** Abhaken hat nicht geklappt (kein Netz, Server weg) – nicht still zurückspringen */
export const KID_RETRY = 'Das hat gerade nicht geklappt. Tipp bitte gleich noch einmal.';

// Für VoiceOver: ganze, kurze Sätze statt Zeichen („⭐“ würde als „weißer mittelgroßer Stern“ gelesen)

/** „ein Stern“ / „5 Sterne“; acc = „Du hast einen Stern“ */
export const starsSay = (n: number, acc = false) => (n === 1 ? (acc ? 'einen Stern' : 'ein Stern') : `${n} Sterne`);

/** Uhrzeit wie gesprochen: „07:30“ → „7 Uhr 30“, „08:00“ → „8 Uhr“ */
export function timeSay(time: string): string {
  const [h, m] = time.split(':').map(Number);
  return `${h} Uhr${m ? ` ${m}` : ''}`;
}

/** Aufgaben-Karte in „Mein Tag“ (ob erledigt, sagt VoiceOver selbst über den Schalter-Zustand) */
export function cardSay(c: { text: string; time?: string; forAll: boolean; later: boolean }): string {
  return [c.text, c.time && `um ${timeSay(c.time)}`, c.forAll && 'für alle', c.later && 'Stern gibt es ab morgen'].filter(Boolean).join(', ');
}

/** Stufe: „Du bist Entdecker. Noch 5 Sterne bis Forscher.“ */
export const rankSay = (rank: string, toNext: number, next: string) => `Du bist ${rank}. Noch ${starsSay(toNext)} bis ${next}.`;
