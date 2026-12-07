// Welche Stimme liest vor? Apple liefert neben den guten deutschen Stimmen auch Spaß- und Billigstimmen
// (Eloquence: „Grandma“, „Rocko“ …), die Safari oft zuerst nennt – die klingen blechern. Liste: github.com/readium/speech (json/filters).

type Voice = Pick<SpeechSynthesisVoice, 'name' | 'lang'> & { localService?: boolean };

/** Eloquence- und Spaßstimmen (Apple) – nie zum Vorlesen nehmen */
const BAD = new Set(['eddy', 'flo', 'grandma', 'grandpa', 'jacques', 'reed', 'rocko', 'sandy', 'shelley', 'fred', 'junior', 'kathy', 'ralph',
  'albert', 'bad', 'bahh', 'bells', 'boing', 'bubbles', 'cellos', 'good', 'jester', 'organ', 'superstar', 'trinoids', 'whisper', 'wobble', 'zarvox', 'espeak']);
/** Gute deutsche Stimmen auf iPad/iPhone/Mac, beste zuerst (readium/speech json/de.json) */
const GOOD = ['anna', 'petra', 'helena', 'markus', 'viktor', 'yannick', 'martin'];

const first = (name: string) => name.trim().split(/[\s(]/)[0]!.toLowerCase();

function score(v: Voice): number {
  const n = v.name.toLowerCase();
  let s = 0;
  if (/premium/.test(n)) s += 40; // beste Apple-Stufe (in den Einstellungen geladen)
  else if (/erweitert|enhanced|natural|google/.test(n)) s += 30;
  const g = GOOD.indexOf(first(v.name));
  if (g >= 0) s += 20 - g;
  if (v.lang.toLowerCase().replace('_', '-') === 'de-de') s += 5; // Hochdeutsch vor Österreich/Schweiz
  return s;
}

/** Gute deutsche Stimmen, beste zuerst (ohne Spaßstimmen) – zum Durchprobieren, falls eine stumm bleibt */
export function rankVoices<V extends Voice>(voices: readonly V[]): V[] {
  return voices.filter((v) => v.lang.toLowerCase().startsWith('de') && !BAD.has(first(v.name)))
    .map((v, i) => ({ v, s: score(v), i })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.v);
}

/** Beste deutsche Stimme oder undefined (dann wählt das Gerät selbst – besser als eine Spaßstimme) */
export const pickVoice = <V extends Voice>(voices: readonly V[]): V | undefined => rankVoices(voices)[0];
