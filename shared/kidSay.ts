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
