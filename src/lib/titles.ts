/** Symbol am Titelanfang („🛒 Wocheneinkauf“) mit geschützter Leerstelle an das erste Wort binden: in schmalen Kacheln
 *  bricht sonst die Zeile hinter dem Symbol um und es steht allein da. Passt das Wort nicht, trennt es selbst. */
export const glueSymbol = (title: string) =>
  title.replace(/^((?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:[\uFE0F\u200D\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}])*)[ \t]+/u, '$1\u00A0');
