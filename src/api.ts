// Zugang zur Server-API. Eingaben und Antworten kommen als Typen direkt aus den Server-Routen (server/routes/index.ts):
// ändert sich dort etwas, meldet die Typprüfung jede Stelle in der App, die nicht mehr passt.
import { withPin } from './lib/pinGate';
import { markContact } from './lib/contact';
import { fetchWithin, timeoutFor } from './lib/timeout';
import { hc, type ClientResponse } from 'hono/client';
import type { SuccessStatusCode } from 'hono/utils/http-status';
import type { ApiType } from '../server/routes/index.ts';
import type { EventInput, EventPatch, Member, MealSlot, ReminderPrefs, RemoteRef, SettingsPatch, TimetableInput, TodoList, WriteTarget } from '../shared/types';
import type { PeopleScope } from '../shared/eventPeople';
import { APP_HEADER } from '../shared/app';
import { appTag } from './lib/version';

export type { DeepPartial, EventInput } from '../shared/types';

export class ApiError extends Error {
  readonly status: number;
  readonly data?: unknown;
  constructor(status: number, message: string, data?: unknown) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

/** Loeschen (auch „Termin entfaellt“) darf das Schliessen der Seite ueberleben – kleine Anfragen ohne grossen Inhalt */
export const keepsAlive = (method: string, path: string) => method === 'DELETE' || (method === 'POST' && /^\/(events\/[^/]+\/skip|sync\/events\/delete)$/.test(path));

/** Eigener App-Stand (fehlt in Unit-Tests ohne Vite) */
const OWN_TAG = typeof __APP_VERSION__ === 'string' ? appTag({ version: __APP_VERSION__, ...__APP_GIT__ }) : null;

/** Für Ergänzungen in eigenen Dateien (z. B. `src/apiFamily.ts`), damit diese hier klein bleibt */
export const client = hc<ApiType>('/api', {
  fetch: (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input), location.origin);
    // Ausstehendes Loeschen (Rueckgaengig-Frist) soll auch beim Schliessen der App ankommen. Nur dafuer:
    // Browser erlauben zusammen hoechstens 64 KB solcher Anfragen gleichzeitig.
    // Wand-iPad: „Nur mit Eltern-PIN“ ⇒ nach der PIN fragen und wiederholen (src/lib/pinGate.ts)
    // jede Antwort (auch eine Fehlermeldung) heißt: Kompass-Rechner erreichbar ⇒ für „Stand von …“ merken
    // eigenen Stand mitschicken: Einstellungen → Verwaltung → Zustand zeigt die Version je Gerät
    // Zeitlimit: hängt die Verbindung, gilt das als Netzfehler (src/lib/timeout.ts)
    const headers = new Headers(init?.headers);
    if (OWN_TAG) headers.set(APP_HEADER, OWN_TAG);
    return withPin(() => fetchWithin(input, { ...init, headers, credentials: 'same-origin', keepalive: keepsAlive(init?.method ?? 'GET', url.pathname.replace(/^\/api/, '')) }, timeoutFor(init?.method))
      .then((res) => { markContact(); return res; }));
  },
});

/** Erfolgs-Antwort einer Route (Fehler-Antworten wie {error} fallen heraus) */
type Ok<R> = R extends ClientResponse<infer T, infer S, infer _F> ? (S extends SuccessStatusCode ? T : never) : never;

/** Antwort lesen; bei Fehler ApiError mit der Meldung des Servers */
export const ok = async <R extends ClientResponse<unknown, number, string>>(call: Promise<R>) => read(await call) as Promise<Ok<R>>;
async function read(res: Response | ClientResponse<unknown, number, string>): Promise<unknown> {
  const data: unknown = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? `HTTP ${res.status}`, data);
  return data;
}

type Json<F extends (...a: never[]) => unknown> = Parameters<F>[0] extends { json: infer J } ? J : never;
/** Eingaben – genau das, was der Server annimmt */
export type TodoInput = Json<typeof client.todos.$post>;
export type UserInput = Json<typeof client.users.$post>;
export type CalendarInput = Json<typeof client.calendars.$post>;
export type MemberInput = Json<typeof client.members.$post>;

const iso = (d: Date) => d.toISOString();

export const api = {
  // Anmeldung
  authStatus: () => ok(client.auth.status.$get()),
  /** Liegt ausserhalb der Routen (ohne Anmeldung, auch fuer den Dienst-Check) */
  health: async () => (await read(await fetchWithin('/api/health'))) as { ok: boolean; version: string; commit: string | null; date: string | null; startedAt: string },
  setup: (b: { setupCode: string; username: string; displayName: string; password: string }) => ok(client.auth.setup.$post({ json: b })),
  login: (username: string, password: string) => ok(client.auth.login.$post({ json: { username, password } })),
  logout: () => ok(client.auth.logout.$post()),

  // Eigenes Konto
  saveProfile: (p: { name?: string; emoji?: string; color?: string }) => ok(client.me.profile.$put({ json: p })),
  finishOnboarding: () => ok(client.me.onboarded.$post()),
  clientError: (r: { message: string; stack: string; view: string; version: string }) => ok(client['client-error'].$post({ json: r })),
  changePassword: (current: string, next: string) => ok(client.me.password.$put({ json: { current, next } })),
  sessions: () => ok(client.me.sessions.$get()),
  revokeSession: (id: string) => ok(client.me.sessions[':id'].$delete({ param: { id } })),
  createToken: (name: string) => ok(client.me.tokens.$post({ json: { name } })),

  // Erinnerungen (Push)
  saveReminders: (r: ReminderPrefs) => ok(client.me.reminders.$put({ json: r })),
  pushKey: () => ok(client.push.key.$get()),
  pushDevices: () => ok(client.push.subscriptions.$get()),
  pushHealth: () => ok(client.push.health.$get()),
  addPushDevice: (sub: PushSubscriptionJSON) => ok(client.push.subscriptions.$post({ json: { endpoint: sub.endpoint, keys: sub.keys } })),
  removePushDevice: (id: string) => ok(client.push.subscriptions[':id'].$delete({ param: { id } })),
  testPush: () => ok(client.push.test.$post()),

  // Benutzerverwaltung (nur Admin)
  users: () => ok(client.users.$get()),
  addUser: (u: UserInput) => ok(client.users.$post({ json: u })),
  updateUser: (id: string, u: UserInput) => ok(client.users[':id'].$patch({ param: { id }, json: u })),
  deleteUser: (id: string) => ok(client.users[':id'].$delete({ param: { id } })),
  revokeUser: (id: string) => ok(client.users[':id'].revoke.$post({ param: { id } })),

  // Familie & Einstellungen
  settings: () => ok(client.settings.$get()),
  saveSettings: (s: SettingsPatch) => ok(client.settings.$put({ json: s })),
  members: () => ok(client.members.$get()),
  addMember: (m: MemberInput) => ok(client.members.$post({ json: m })),
  updateMember: (id: string, m: MemberInput) => ok(client.members[':id'].$patch({ param: { id }, json: m })),
  deleteMember: (id: string) => ok(client.members[':id'].$delete({ param: { id } })),
  /** Foto: rohe Bilddaten statt JSON */
  uploadPhoto: async (id: string, photo: Blob) =>
    (await read(await fetchWithin(`/api/members/${encodeURIComponent(id)}/photo`, { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': photo.type }, body: photo }, timeoutFor('PUT')))) as Member,
  deletePhoto: (id: string) => ok(client.members[':id'].photo.$delete({ param: { id } })),

  // Kalender
  calendars: () => ok(client.calendars.$get()),
  addCalendar: (c: CalendarInput) => ok(client.calendars.$post({ json: c })),
  updateCalendar: (id: string, c: CalendarInput) => ok(client.calendars[':id'].$patch({ param: { id }, json: c })),
  deleteCalendar: (id: string) => ok(client.calendars[':id'].$delete({ param: { id } })),
  testCalendar: (url: string) => ok(client.calendars.test.$post({ json: { url } })),
  refreshCalendars: () => ok(client.calendars.refresh.$post()),
  events: (from: Date, to: Date) => ok(client.events.$get({ query: { from: iso(from), to: iso(to) } })),
  addEvent: (e: EventInput) => ok(client.events.$post({ json: e })),
  updateEvent: (id: string, e: EventPatch) => ok(client.events[':id'].$patch({ param: { id }, json: e })),
  deleteEvent: (id: string) => ok(client.events[':id'].$delete({ param: { id } })),
  /** Ein Vorkommen einer Serie auslassen bzw. wiederherstellen (date = YYYY-MM-DD) */
  skipOccurrence: (id: string, date: string) => ok(client.events[':id'].skip.$post({ param: { id }, json: { date } })),
  unskipOccurrence: (id: string, date: string) => ok(client.events[':id'].skip[':date'].$delete({ param: { id, date } })),

  // Zwei-Wege-Sync (Google, Microsoft, iCloud/CalDAV)
  syncStatus: () => ok(client.sync.status.$get()),
  syncAccounts: () => ok(client.sync.accounts.$get()),
  /** Google/Microsoft: Anmeldung laeuft als Seitenwechsel zum Anbieter und zurueck */
  connectUrl: (p: 'google' | 'microsoft', memberId: string | null) => `/api/sync/oauth/${p}/start?memberId=${encodeURIComponent(memberId ?? '')}`,
  connectCaldav: (b: { memberId: string | null; email: string; password: string; serverUrl?: string }) => ok(client.sync.caldav.$post({ json: b })),
  updateSyncAccount: (id: string, b: { enabled?: Record<string, boolean>; defaultCalendarId?: string }) => ok(client.sync.accounts[':id'].$patch({ param: { id }, json: b })),
  refreshSyncAccount: (id: string) => ok(client.sync.accounts[':id'].refresh.$post({ param: { id } })),
  deleteSyncAccount: (id: string) => ok(client.sync.accounts[':id'].$delete({ param: { id } })),
  addRemoteEvent: (t: WriteTarget, e: EventInput, writeId?: string) => ok(client.sync.events.$post({ json: { ...t, ...e, writeId } })),
  updateRemoteEvent: (ref: RemoteRef, e: EventInput) => ok(client.sync.events.$patch({ json: { ...e, ref } })),
  /** „Für wen?“ bei einem Online-Termin – nur in Kompass (id = Feld `id` aus `GET /events`) */
  /** series = Feld `series` des Termins; scope 'series' = für alle Termine der Serie */
  setRemotePeople: (id: string, memberIds: string[], end: string, series?: string, scope: PeopleScope = 'one') =>
    ok(client.sync.events.people.$put({ json: { id, memberIds, end, series, scope } })),
  deleteRemoteEvent: (ref: RemoteRef, scope: 'one' | 'series', start: string, allDay: boolean) => ok(client.sync.events.delete.$post({ json: { ref, scope, start, allDay } })),

  // Stundenplan
  timetables: () => ok(client.timetables.$get()),
  /** `previousValidFrom`: beim Bearbeiten das bisherige „gilt ab“ (ersetzt den alten Plan) */
  saveTimetable: (memberId: string, t: TimetableInput) => ok(client.timetables[':memberId'].$put({ param: { memberId }, json: t })),
  /** Nur einen Plan loeschen (validFrom: Datum oder null = Plan ohne Startdatum) */
  deleteTimetable: (memberId: string, validFrom: string | null) => ok(client.timetables[':memberId'].$delete({ param: { memberId }, query: { validFrom: validFrom ?? '' } })),

  // Aufgaben & Listen
  todos: () => ok(client.todos.$get()),
  /** `duplicate`: stand schon offen auf der Einkaufsliste – nichts Neues angelegt */
  addTodo: (t: TodoInput & { title: string; list: TodoList }) => ok(client.todos.$post({ json: t })),
  updateTodo: (id: string, t: TodoInput) => ok(client.todos[':id'].$patch({ param: { id }, json: t })),
  deleteTodo: (id: string) => ok(client.todos[':id'].$delete({ param: { id } })),
  clearDone: ({ list, ids }: { list: TodoList; ids: string[] }) => ok(client.todos['clear-done'].$post({ json: { list, ids } })),
  stars: () => ok(client.todos.stars.$get()),
  rankSeen: (memberId: string, index: number) => ok(client.todos.stars[':memberId'].seen.$post({ param: { memberId }, json: { index } })),
  resetStars: (memberId: string) => ok(client.todos.stars[':memberId'].reset.$post({ param: { memberId } })),

  // Karte im Termin: Ort ⇒ Koordinaten (null = nicht gefunden / Karte aus); Sicherung; Suche
  geo: (q: string) => ok(client.geo.$get({ query: { q } })),
  backupStatus: () => ok(client.admin.backup.$get()),
  systemStatus: () => ok(client.admin.status.$get()),
  search: (q: string) => ok(client.search.$get({ query: { q } })),

  // Essensplaner
  meals: (from: string, to: string) => ok(client.meals.$get({ query: { from, to } })),
  setMeal: (date: string, slot: MealSlot, title: string) => ok(client.meals[':date'][':slot'].$put({ param: { date, slot }, json: { title } })),
};
