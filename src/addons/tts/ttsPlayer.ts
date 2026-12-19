// Vorlesen mit der Stimme vom Kompass-Server (server/addons/tts/tts.ts: Eva über Piper). Klappt es nicht (offline, keine
// Stimme eingerichtet, Fehler, hängt), ruft play() fallback – dann liest die Gerätestimme (src/addons/tts/speak.ts).
// Safari (iPad/iPhone) spielt Ton nur aus einem Tipp heraus: ein einziges <audio>, dessen play() direkt im Tipp startet.
// Einmal so freigeschaltet, darf es später wieder spielen (z. B. „neue Stufe“ ohne Tipp).

/** So lange darf der Server brauchen, bis der Ton läuft (Eva braucht für einen neuen Satz meist unter 1 s) */
export const WAIT_MS = 6000;
/** Nach einem Fehler so lange gleich die Gerätestimme nehmen, dann wieder nachfragen */
export const RECHECK_MS = 5 * 60_000;

type El = Pick<HTMLAudioElement, 'src' | 'play' | 'pause'> & { onplaying: (() => void) | null; onerror: (() => void) | null };
type Deps = { make: () => El; online: () => boolean; now: () => number; status: () => Promise<boolean> };

const realStatus = () =>
  fetch('/api/tts/status', { credentials: 'same-origin' })
    .then((r) => (r.ok ? (r.json() as Promise<{ available?: unknown }>) : { available: false }))
    .then((j) => j.available === true);
const browser = (): Deps => ({
  make: () => new Audio() as unknown as El,
  online: () => typeof navigator === 'undefined' || navigator.onLine !== false,
  now: () => Date.now(),
  status: realStatus,
});

/** Zustand eines Players: 'unknown' = probieren · 'yes' · 'no' bis noUntil */
export function createPlayer(deps: Deps = browser()) {
  let state: 'unknown' | 'yes' | 'no' = 'unknown';
  let noUntil = 0;
  let el: El | null = null;
  let run = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const check = () =>
    deps.status().then(
      (ok) => {
        state = ok ? 'yes' : 'no';
        if (!ok) noUntil = deps.now() + RECHECK_MS;
      },
      () => {
        /* nicht erreichbar: weiter probieren, beim Abspielen zeigt sich's */
      },
    );

  /** Stimme vom Server nehmen? (offline oder kürzlich gescheitert ⇒ nein; nach der Pause neu nachfragen) */
  const usable = () => {
    if (!deps.online()) return false;
    if (state === 'no' && deps.now() >= noUntil) {
      state = 'unknown';
      void check();
    }
    return state !== 'no';
  };

  const stop = () => {
    run++;
    clearTimeout(timer);
    el?.pause();
  };

  /** Direkt im Tipp aufrufen. fallback() kommt höchstens einmal, nur wenn dieser Satz noch dran ist. */
  const play = (text: string, fallback: () => void) => {
    stop();
    const id = run;
    const a = (el ??= deps.make());
    let settled = false;
    const fail = () => {
      if (settled || id !== run) return;
      settled = true;
      clearTimeout(timer);
      a.pause();
      state = 'no';
      noUntil = deps.now() + RECHECK_MS;
      fallback();
    };
    a.onplaying = () => {
      if (id === run) {
        settled = true;
        state = 'yes';
        clearTimeout(timer);
      }
    };
    a.onerror = fail;
    timer = setTimeout(fail, WAIT_MS);
    a.src = `/api/tts?text=${encodeURIComponent(text)}`;
    // Abbruch durch den nächsten Satz (AbortError) ist kein Fehler
    a.play()?.catch((e: unknown) => {
      if ((e as { name?: string })?.name !== 'AbortError') fail();
    });
  };

  return { check, usable, play, stop };
}

export const player = createPlayer();
