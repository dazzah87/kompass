// Rein: „Wer fährt, wer holt ab?“ – freiwillig je Termin (bei Serien je einzelner Termin, z. B. „diese Woche fährt …“).
// Gilt für alle Termin-Arten gleich (eigene, verbundene Konten, Kalender-Links); Schlüssel = Kennung aus `GET /events`.

/** Bringt hin (`to`) bzw. holt ab (`from`): Kennung eines Erwachsenen; `end` = Ende des Termins (zum Aufräumen) */
export interface Ride {
  to?: string;
  from?: string;
  end: string;
}
export type EventRides = Record<string, Ride>;
/** Am Termin gezeigt (ohne Eintrag fehlt das Feld) */
export interface RideInfo {
  to?: string;
  from?: string;
}

/** So lange nach Terminende bleibt der Eintrag gespeichert (Rückblick im Kalender) */
export const RIDE_KEEP_DAYS = 60;
/** Obergrenze: schützt die Datei vor endlosem Wachstum */
export const MAX_RIDES = 3000;

/** Fahrdienst speichern (neues Objekt). Beide leer ⇒ Eintrag weg. Räumt vergangene Termine auf. */
export function withRide(map: EventRides, id: string, ride: RideInfo, end: string, now: Date): EventRides {
  const oldest = +now - RIDE_KEEP_DAYS * 86_400_000;
  const out: EventRides = {};
  for (const [k, v] of Object.entries(map)) if (k !== id && Date.parse(v.end) >= oldest) out[k] = v;
  if (ride.to || ride.from) out[id] = { ...(ride.to ? { to: ride.to } : {}), ...(ride.from ? { from: ride.from } : {}), end };
  const keys = Object.keys(out);
  if (keys.length <= MAX_RIDES) return out;
  const age = (k: string) => Date.parse(out[k]!.end);
  for (const k of keys.sort((a, b) => age(a) - age(b)).slice(0, keys.length - MAX_RIDES)) delete out[k];
  return out;
}

/** Fahrdienst an die Termine hängen (nur wo einer eingetragen ist) */
export const withRides = <T extends { id: string }>(events: T[], map: EventRides): (T & { ride?: RideInfo })[] =>
  events.map((e) => {
    const r = Object.hasOwn(map, e.id) ? map[e.id] : undefined;
    return r ? { ...e, ride: { ...(r.to ? { to: r.to } : {}), ...(r.from ? { from: r.from } : {}) } } : e;
  });

/** Person gelöscht: als Fahrer streichen (ohne Fahrer bleibt kein Eintrag) */
export function ridesWithoutMember(map: EventRides, memberId: string): EventRides {
  const out: EventRides = {};
  for (const [k, v] of Object.entries(map)) {
    const to = v.to === memberId ? undefined : v.to;
    const from = v.from === memberId ? undefined : v.from;
    if (to || from) out[k] = { ...(to ? { to } : {}), ...(from ? { from } : {}), end: v.end };
  }
  return out;
}

/** Konto bzw. Kalender-Link entfernt: seine Einträge weg */
export const ridesWithoutSource = (map: EventRides, sourceId: string): EventRides =>
  Object.fromEntries(Object.entries(map).filter(([k]) => !k.startsWith(`${sourceId}:`)));

/** Eigener Termin gelöscht: Einträge des Termins und all seiner Serientermine weg */
export const ridesWithoutEvent = (map: EventRides, eventId: string): EventRides =>
  Object.fromEntries(Object.entries(map).filter(([k]) => k !== eventId && !k.startsWith(`${eventId}:`)));

/** Kurztext, z. B. „Bringt Nutzer 2 · holt ab Nutzer 1“ (unbekannte Personen fallen weg) */
export function rideText(ride: RideInfo | undefined, name: (id: string) => string | undefined): string {
  const to = ride?.to && name(ride.to);
  const from = ride?.from && name(ride.from);
  if (to && from && ride?.to === ride?.from) return `${to} bringt und holt ab`;
  return [to && `Bringt ${to}`, from && `${to ? 'holt' : 'Holt'} ab ${from}`].filter(Boolean).join(' · ');
}
