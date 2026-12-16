// Telefonnummer lesbar anzeigen: Vorwahl abgesetzt („03322 000000“, „030 19240“, „0170 1234567“).
// Nur zur Anzeige – gespeichert bleibt, was eingetragen wurde. Schon gegliederte Nummern (mit Leerzeichen,
// „/“ oder „-“) und Kurzwahlen (110, 22833) bleiben, wie sie sind. Die Länge der Vorwahl ist eine Näherung
// nach den Regeln des deutschen Nummernplans, keine vollständige Liste.

/** Zweistellige Vorwahlen (ohne 0): Berlin, Hamburg, Frankfurt, München */
const TWO = new Set(['30', '40', '69', '89']);
/** Dreistellige Vorwahlen, die nicht auf 1 enden (u. a. Ruhrgebiet, Bonn, Halle, Cottbus) */
const THREE = new Set(['202', '203', '208', '209', '212', '214', '228', '234', '340', '345', '355', '365', '375', '385', '395', '906']);

/** Länge der Vorwahl ohne führende 0 für eine reine Ziffernfolge (ohne 0 am Anfang) */
function areaLength(n: string): number {
  if (TWO.has(n.slice(0, 2))) return 2;
  if (/^15/.test(n)) return 4; // Mobilfunk 015xx
  if (/^1[67]/.test(n)) return 3; // Mobilfunk 016x, 017x
  if (/^(800|180|900|700|137)/.test(n)) return 3; // Dienste wie 0800
  if (THREE.has(n.slice(0, 3)) || /^[2-9][0-9]1/.test(n)) return 3; // dreistellige Ortsnetze enden auf 1 (0201, 0331, 0911)
  return 4; // sonst meist vierstellig (03322, 06221 …)
}

export function formatPhone(raw: string): string {
  const s = raw.trim();
  if (/[\s/-]/.test(s)) return s; // schon gegliedert: so lassen
  const intl = /^(\+49|0049)(\d+)$/.exec(s);
  if (intl) return `+49 ${split(intl[2]!)}`;
  if (!/^0\d{6,}$/.test(s)) return s; // Kurzwahl, Ausland oder Unbekanntes
  return `0${split(s.slice(1))}`;
}

function split(n: string): string {
  const k = areaLength(n);
  return n.length - k < 3 ? n : `${n.slice(0, k)} ${n.slice(k)}`;
}
