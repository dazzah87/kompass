// Eine Uhr für die ganze App: alle `useNow` (Kopfzeile, Kalender, Stundenplan, Ruhebild …) hängen an EINEM Zeitgeber.
// Er wacht nur zur nächsten fälligen Stelle auf (z. B. volle Minute) und weckt genau die Ansichten, die dann dran sind.
// Am Dauer-iPad spart das Weckvorgänge (vorher je Ansicht ein eigener Zeitgeber, alle leicht versetzt).

interface Sub {
  ms: number;
  due: number;
  fn: () => void;
}
const subs = new Set<Sub>();
let timer: ReturnType<typeof setTimeout> | undefined;

/** Nächster ausgerichteter Zeitpunkt (+5 ms, damit es sicher NACH der vollen Sekunde/Minute ist) */
const nextDue = (ms: number, now: number) => now - (now % ms) + ms + 5;

function arm() {
  clearTimeout(timer);
  timer = undefined;
  if (!subs.size) return;
  let due = Infinity;
  for (const s of subs) due = Math.min(due, s.due);
  timer = setTimeout(fire, Math.max(0, due - Date.now()));
}

function fire() {
  const now = Date.now();
  for (const s of [...subs])
    if (s.due <= now) {
      s.due = nextDue(s.ms, now);
      s.fn();
    }
  arm();
}

/** Zurück in den Vordergrund (iPad war aus, Tab im Hintergrund): alle sofort auf die aktuelle Zeit */
function wake() {
  if (globalThis.document?.visibilityState === 'hidden') return;
  const now = Date.now();
  for (const s of [...subs]) {
    s.due = nextDue(s.ms, now);
    s.fn();
  }
  arm();
}

/** `fn` alle `ms` (ausgerichtet) aufrufen; liefert das Abmelden */
export function onTick(ms: number, fn: () => void): () => void {
  const s: Sub = { ms, fn, due: nextDue(ms, Date.now()) };
  if (!subs.size) globalThis.document?.addEventListener('visibilitychange', wake);
  subs.add(s);
  arm();
  return () => {
    subs.delete(s);
    if (!subs.size) globalThis.document?.removeEventListener('visibilitychange', wake);
    arm();
  };
}

/** Nur für Tests: wie viele Ansichten gerade an der Uhr hängen */
export const tickSubscribers = () => subs.size;
