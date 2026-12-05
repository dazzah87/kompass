// Eltern-PIN am Wand-iPad: antwortet der Server „Nur mit Eltern-PIN“ (403, pin: true), fragt die App nach der PIN
// und wiederholt die Anfrage einmal. Gleichzeitige Anfragen teilen sich eine Abfrage.

type Ask = () => Promise<boolean>;
let ask: Ask | null = null;
let pending: Promise<boolean> | null = null;
let unlockedUntil = 0;

/** Die Oberfläche (PinHost) meldet hier, wie sie fragt – und bis wann entsperrt ist */
export const setPinAsker = (f: Ask | null) => { ask = f; };
export const setUnlockedUntil = (ms: number | null) => { unlockedUntil = ms ?? 0; };

/** Einmal fragen (laufende Abfrage wird geteilt). true = entsperrt */
export function askPin(): Promise<boolean> {
  if (!ask) return Promise.resolve(false);
  pending ??= ask().finally(() => { pending = null; });
  return pending;
}

/** Vor Aktionen, die erst später beim Server ankommen (Löschen mit „Rückgängig“): jetzt schon sicherstellen */
export const ensureParent = (isWall: boolean, now = Date.now()) => (!isWall || unlockedUntil > now ? Promise.resolve(true) : askPin());

/** Für den Abruf: bei „PIN nötig“ fragen und einmal wiederholen; abgebrochen ⇒ ursprüngliche Antwort */
export async function withPin(run: () => Promise<Response>): Promise<Response> {
  const res = await run();
  if (res.status !== 403) return res;
  const data = (await res.clone().json().catch(() => null)) as { pin?: boolean } | null;
  if (!data?.pin) return res;
  return (await askPin()) ? run() : res;
}
