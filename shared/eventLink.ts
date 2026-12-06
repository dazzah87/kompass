// Link zum Termin im Original (aus dem Kalender-Abo, iCal-Feld URL) – z. B. SpielerPlus zum Zu-/Absagen. Rein.
// Nur https-Adressen; alles andere (javascript:, http:, Unsinn) fällt weg.

/** Sicherer Link oder undefined */
export function safeLink(raw: string | undefined): string | undefined {
  const s = (raw ?? '').trim();
  if (!s || s.length > 500) return undefined;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' && u.hostname.includes('.') ? u.href : undefined;
  } catch {
    return undefined;
  }
}

/** Beschriftung des Knopfs: bekannte Dienste beim Namen, sonst die Adresse */
export function linkLabel(url: string): string {
  const host = new URL(url).hostname.replace(/^www\./, '');
  if (host === 'spielerplus.de' || host.endsWith('.spielerplus.de')) return 'Zu-/Absage in SpielerPlus';
  return `Öffnen auf ${host}`;
}
