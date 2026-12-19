// Wann hat dieses Gerät zuletzt den Kompass-Rechner erreicht? Für den Hinweis „Stand von …“ beim Ausfall.
// Jede Antwort des Servers zählt (auch eine Fehlermeldung – er war ja erreichbar); gemerkt je Gerät.

const KEY = 'pk.contact';
let last = 0;
try {
  last = Number(localStorage.getItem(KEY)) || 0;
} catch {
  /* privater Modus */
}

export function markContact(now = Date.now()) {
  const write = now - last > 10_000; // höchstens alle 10 s schreiben
  last = now;
  if (write)
    try {
      localStorage.setItem(KEY, String(now));
    } catch {
      /* egal */
    }
}
export const lastContact = () => last;

/** Kompass ist nur über Tailscale erreichbar (docs/SETUP-Linux.md): unterwegs ist das ausgeschaltete Tailscale der häufigste Grund */
export const REACH_HINT = 'Ist das Gerät online und Tailscale an?';

/** „Stand von 20:45“, gestern „Stand von gestern, 20:45“, sonst mit Datum (rein) */
export function standText(at: number, now: number): string {
  if (!at) return 'Stand unbekannt';
  const d = new Date(at);
  const hm = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(new Date(now)) - day(d)) / 86_400_000);
  if (diff === 0) return `Stand von ${hm} Uhr`;
  if (diff === 1) return `Stand von gestern, ${hm} Uhr`;
  return `Stand vom ${d.getDate()}.${d.getMonth() + 1}., ${hm} Uhr`;
}
