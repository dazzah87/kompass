// Protokoll mit Uhrzeit: launchd schreibt die Ausgabe unverändert nach server.log – ohne Zeit lässt sich
// dort nicht sagen, wann etwas schiefging.
type Logger = Pick<Console, 'log' | 'warn' | 'error'>;

/** Stellt jeder Zeile von log/warn/error die Ortszeit voran (z. B. „2026-12-06 11:42:07“). */
export function stampConsole(con: Logger, now: () => Date = () => new Date()) {
  const stamp = () => {
    const d = now();
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  };
  for (const k of ['log', 'warn', 'error'] as const) {
    const orig = con[k].bind(con);
    con[k] = (...args: unknown[]) => orig(stamp(), ...args);
  }
}
