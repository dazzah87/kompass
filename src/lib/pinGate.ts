// Eltern-PIN am Wand-iPad: antwortet der Server „Nur mit Eltern-PIN“ (403, pin: true), fragt die App nach der PIN
// und wiederholt die Anfrage einmal. Gleichzeitige Anfragen teilen sich eine Abfrage.

type Ask = () => Promise<boolean>;
let ask: Ask | null = null;
let pending: Promise<boolean> | null = null;
let unlockedUntil = 0;
let onUntil: ((ms: number) => void) | null = null;

/** Die Oberfläche (PinHost) meldet hier, wie sie fragt – und bis wann entsperrt ist */
export const setPinAsker = (f: Ask | null) => {
  ask = f;
};
export const setUnlockedUntil = (ms: number | null) => {
  unlockedUntil = ms ?? 0;
};
/** Die Oberfläche hört hier, wenn der Server den Eltern-Modus verlängert hat (Anzeige der Restzeit) */
export const onUnlockExtended = (f: ((ms: number) => void) | null) => {
  onUntil = f;
};

/** Server meldet nach einer Änderung im Eltern-Modus die neue Restzeit (Kopfzeile X-Parent-Left) */
function noteExtension(res: Response, now = Date.now()) {
  noteLeft(Number(res.headers.get('x-parent-left')), now);
}
/** Neue Restzeit vom Server (ms) übernehmen und der Anzeige melden; null/0 ⇒ nichts tun */
export function noteLeft(left: number | null, now = Date.now()) {
  if (!left || left <= 0) return;
  unlockedUntil = now + left;
  onUntil?.(unlockedUntil);
}

/** Bis wann entsperrt (ms nach eigener Uhr; 0 = gesperrt) */
export const getUnlockedUntil = () => unlockedUntil;

/** Einmal fragen (laufende Abfrage wird geteilt). true = entsperrt */
export function askPin(): Promise<boolean> {
  if (!ask) return Promise.resolve(false);
  pending ??= ask().finally(() => {
    pending = null;
  });
  return pending;
}

/** Anlege-Knöpfe zeigen? Eltern-Geräte immer; Wand-iPad nur im Eltern-Modus oder wenn Kinder anlegen dürfen (`wall.kidsCreate`) */
export const mayCreate = (canManage: boolean, kidsCreate: boolean) => canManage || kidsCreate;

/** Vor Aktionen, die erst später beim Server ankommen (Löschen mit „Rückgängig“): jetzt schon sicherstellen */
export const ensureParent = (isWall: boolean, now = Date.now()) => (!isWall || unlockedUntil > now ? Promise.resolve(true) : askPin());

/** Für den Abruf: bei „PIN nötig“ fragen und einmal wiederholen; abgebrochen ⇒ ursprüngliche Antwort */
export async function withPin(run: () => Promise<Response>): Promise<Response> {
  const res = await run();
  noteExtension(res);
  if (res.status !== 403) return res;
  const data = (await res
    .clone()
    .json()
    .catch(() => null)) as { pin?: boolean } | null;
  if (!data?.pin) return res;
  if (!(await askPin())) return res;
  const again = await run();
  noteExtension(again);
  return again;
}
