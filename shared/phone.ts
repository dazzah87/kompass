// Telefonnummer lesbar anzeigen: Vorwahl abgesetzt („03322 000000“, „030 19240“, „0170 1234567“).
// Nur zur Anzeige – gespeichert bleibt, was eingetragen wurde. Schon gegliederte Nummern (mit Leerzeichen,
// „/“ oder „-“) und Kurzwahlen (110, 22833) bleiben, wie sie sind. Die Länge der Ortsvorwahl folgt den
// Mustern von libphonenumber (Apache 2.0, über libphonenumber-js 1.13.18, Format „DE“) – ohne die Bibliothek
// selbst; Mobilfunk und Dienste sind vereinfacht.

/** Ortsvorwahlen ohne 0: zweistellig (Berlin, Hamburg, Frankfurt, München) */
const TWO = /^(?:3[02]|40|[68]9)/;
/** dreistellig (Köln 221, Potsdam 331, Bonn 228, Halle 345 …) */
const THREE = /^(?:2(?:0[1-389]|12[0-8])|3(?:[35-9][15]|4[015])|906|2(?:[13][14]|2[18])|(?:2[4-9]|4[2-9]|[579][1-9]|[68][1-8])1)/;
/** vierstellig; was im Osten (3…) hier nicht passt, ist fünfstellig (Kleinmachnow 33203, Michendorf 33205 …) */
const FOUR =
  /^(?:[24-6]|3(?:3(?:0[1-467]|2[127-9]|3[124578]|7[1257-9]|8[1256]|9[145])|4(?:2[135]|4[13578]|9[1346])|5(?:0[14]|2[1-3589]|6[1-4]|7[13468]|8[13568])|6(?:2[1-489]|3[124-6]|6[13]|7[12579]|8[1-356]|9[135])|7(?:2[1-7]|4[145]|6[1-5]|7[1-4])|8(?:21|3[1468]|6|7[1467]|8[136])|9(?:0[12479]|2[1358]|4[134679]|6[1-9]|7[136]|8[147]|9[1468]))|70[2-8]|8(?:0[2-9]|[1-8])|90[7-9]|[79][1-9]|3[68]4[1347]|3(?:47|60)[1356]|3(?:3[46]|46|5[49])[1246]|3[4579]3[1357])/;

/** Länge der Vorwahl ohne führende 0 für eine reine Ziffernfolge (ohne 0 am Anfang) */
function areaLength(n: string): number {
  if (/^15/.test(n)) return 4; // Mobilfunk 015xx
  if (/^1[67]/.test(n)) return 3; // Mobilfunk 016x, 017x
  if (/^180/.test(n)) return 4; // 01805 …
  if (/^(?:800|900|700|137)/.test(n)) return 3; // Dienste wie 0800
  if (TWO.test(n)) return 2;
  if (THREE.test(n)) return 3;
  if (FOUR.test(n)) return 4;
  return /^3/.test(n) ? 5 : 4;
}

export function formatPhone(raw: string): string {
  const s = raw.trim();
  if (/[\s/-]/.test(s)) return s; // schon gegliedert: so lassen
  const intl = /^(?:\+49|0049)0?(\d+)$/.exec(s); // „+49 0331 …“: die 0 entfällt international
  if (intl) return `+49 ${split(intl[1]!)}`;
  if (!/^0[1-9]\d{5,}$/.test(s)) return s; // Kurzwahl, Ausland (00…) oder Unbekanntes
  return `0${split(s.slice(1))}`;
}

function split(n: string): string {
  const k = areaLength(n);
  return n.length - k < 3 ? n : `${n.slice(0, k)} ${n.slice(k)}`;
}
