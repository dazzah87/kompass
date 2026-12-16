// Zahlen als Wörter für Vorlesen und VoiceOver. Apples deutsche Stimmen (z. B. „Anna (Erweitert)“) sagen bei
// Ziffern sonst manchmal „Homograph Start … Homograph Ende“ mit (Apple-Fehler, communities.apple.com/de/thread/254066932).

const ONES = [
  'null',
  'eins',
  'zwei',
  'drei',
  'vier',
  'fünf',
  'sechs',
  'sieben',
  'acht',
  'neun',
  'zehn',
  'elf',
  'zwölf',
  'dreizehn',
  'vierzehn',
  'fünfzehn',
  'sechzehn',
  'siebzehn',
  'achtzehn',
  'neunzehn',
];
const TENS = ['', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'];

/** 0–999 als Wort („einundzwanzig“, „hundertzwei“); größere Zahlen bleiben Ziffern */
export function numberWord(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 999) return String(n);
  if (n < 20) return ONES[n]!;
  if (n < 100) {
    const u = n % 10;
    const t = TENS[Math.floor(n / 10)]!;
    return u ? `${u === 1 ? 'ein' : ONES[u]}und${t}` : t;
  }
  const h = Math.floor(n / 100);
  const rest = n % 100;
  return `${h === 1 ? 'ein' : ONES[h]}hundert${rest ? numberWord(rest) : ''}`;
}

/** Uhrzeit als Wörter: „07:30“ → „sieben Uhr dreißig“, „13:00“ → „dreizehn Uhr“, „01:00“ → „ein Uhr“ */
export function timeWords(time: string): string {
  const [h = 0, m = 0] = time.split(':').map(Number);
  return `${h === 1 ? 'ein' : numberWord(h)} Uhr${m ? ` ${numberWord(m)}` : ''}`;
}

/** Alle Uhrzeiten und kleinen Zahlen in einem Text als Wörter (auch in selbst getippten Aufgaben-Titeln) */
export const spellNumbers = (text: string) =>
  text
    .replace(/\b(\d{1,2}):(\d{2})\b/g, (_, h: string, m: string) => timeWords(`${h}:${m}`))
    .replace(/\b(\d{1,3})-?mal\b/g, (_, n: string) => `${numberWord(Number(n))}mal`)
    .replace(/\b\d{1,3}\b/g, (d) => numberWord(Number(d)));
