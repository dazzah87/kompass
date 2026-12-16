// Kalender-Anbieter: Erkennung aus E-Mail-Adresse oder Link, typische Fehler beim Kopieren erkennen.
import type { CalendarProvider } from './types.ts';

type Real = Exclude<CalendarProvider, 'demo'>;

export const PROVIDER_INFO: Record<CalendarProvider, { label: string; short: string }> = {
  google: { label: 'Gmail / Google', short: 'G' },
  outlook: { label: 'Outlook / Hotmail / Microsoft 365', short: 'O' },
  icloud: { label: 'iCloud / Apple', short: 'iC' },
  ics: { label: 'Anderer (iCal-Link)', short: '📅' },
  demo: { label: 'Beispieldaten', short: 'D' },
};

const DOMAINS: [RegExp, Real][] = [
  [/^(gmail|googlemail)\.com$/, 'google'],
  [/^(outlook|hotmail|live|msn|windowslive)\.[a-z.]+$/, 'outlook'],
  [/^(icloud|me|mac)\.com$/, 'icloud'],
];

const HOSTS: [RegExp, Real][] = [
  [/(^|\.)calendar\.google\.com$|(^|\.)google\.com$/, 'google'],
  [/^outlook\.(live|office365|office)\.com$/, 'outlook'],
  [/(^|\.)icloud\.com$/, 'icloud'],
];

/** "name@hotmail.de" -> 'outlook'. Unbekannte Domains (GMX, Web.de, Yahoo, eigene) -> 'ics'. */
export function providerFromEmail(email: string): Real {
  const domain = email.trim().toLowerCase().split('@')[1] ?? '';
  return DOMAINS.find(([re]) => re.test(domain))?.[1] ?? 'ics';
}

/** Anbieter aus einem Link, falls erkennbar. */
export function providerFromUrl(url: string): Real | null {
  try {
    const host = new URL(url.trim().replace(/^webcal:/i, 'https:')).hostname.toLowerCase();
    return HOSTS.find(([re]) => re.test(host))?.[1] ?? null;
  } catch {
    return null;
  }
}

/** Typische Verwechslungen beim Kopieren erkennen und freundlich erklaeren. null = sieht gut aus. */
export function feedUrlProblem(url: string): string | null {
  const u = url.trim();
  if (!u) return null;
  if (/^[^@\s]+@[^@\s]+$/.test(u)) return 'Das ist eine E-Mail-Adresse. Hier gehört der iCal-Link des Kalenders hin.';
  if (!/^(https|webcal):\/\//i.test(u)) return 'Der Link muss mit https:// oder webcal:// beginnen.';
  if (/calendar\.google\.com\/calendar\/(embed|u\/|r)/i.test(u)) {
    return 'Das ist der Link zur Google-Webseite. Benötigt wird die „Geheime Adresse im iCal-Format“ (endet auf .ics).';
  }
  if (/outlook\.(live|office365|office)\.com/i.test(u) && /\.html(\?|$)/i.test(u)) {
    return 'Das ist der HTML-Link von Outlook. Bitte den ICS-Link kopieren (endet auf .ics).';
  }
  return null;
}

/** Kurze Anleitung je Anbieter (Text, ohne HTML) */
export const PROVIDER_HELP: Record<Real, string> = {
  google:
    'calendar.google.com im Browser öffnen → ⚙️ Einstellungen → links den Kalender wählen → „Kalender integrieren“ → „Geheime Adresse im iCal-Format“ kopieren.',
  outlook:
    'outlook.live.com (bzw. Outlook im Web für Microsoft 365) öffnen → ⚙️ Einstellungen → Kalender → Geteilte Kalender → „Kalender veröffentlichen“ → Kalender + „Alle Details anzeigen“ → Veröffentlichen → ICS-Link kopieren.',
  icloud:
    'In der Kalender-App (iPhone oder Mac) beim Kalender auf ⓘ tippen → „Öffentlicher Kalender“ einschalten → „Link teilen“ → Link kopieren (beginnt mit webcal://).',
  ics: 'Jeder Kalender mit https://- oder webcal://-Link (.ics), z. B. Yahoo, Proton, Nextcloud, Schulferien oder Vereinskalender wie SpielerPlus (dort beim Kalender-Abo den ganzen Link aus dem Textfeld kopieren).',
};
