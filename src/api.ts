import type {
  AuthStatus, CalendarEvent, CalendarProvider, CalendarSource, FeedTestResult, LocalEvent, Meal, MealSlot, Member,
  PushDevice, ReminderPrefs, RemoteRef, Role, SearchResult, SessionInfo, Settings, StarCount, SyncAccount, SyncStatus, Timetable, Todo, TodoList, User, WriteTarget,
} from '../shared/types';
import type { BackupStatus } from '../shared/problems';

/** Teil-Aenderung, auch fuer verschachtelte Einstellungen */
export type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };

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

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  const json = body === undefined ? undefined : JSON.stringify(body);
  const res = await fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    headers: json === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: json,
    // Ausstehendes Loeschen (Rueckgaengig-Frist) soll auch beim Schliessen der App ankommen. Nur dafuer:
    // Browser erlauben zusammen hoechstens 64 KB solcher Anfragen gleichzeitig.
    keepalive: keepsAlive(method, path),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? `HTTP ${res.status}`, data);
  return data as T;
}

export type EventInput = Pick<LocalEvent, 'title' | 'start' | 'end' | 'allDay' | 'memberIds' | 'repeat' | 'repeatUntil'> & { location?: string; notes?: string; pauseInHolidays?: boolean };
export type UserInput = { username: string; displayName: string; role: Role; password: string; memberId: string | null; createPerson?: boolean };
export type CalendarInput = { provider: CalendarProvider; url: string; account: string; name?: string; memberId: string | null };

export const api = {
  // Anmeldung
  authStatus: () => req<AuthStatus>('GET', '/auth/status'),
  health: () => req<{ ok: boolean; version: string; commit: string | null; date: string | null; startedAt: string }>('GET', '/health'),
  setup: (b: { setupCode: string; username: string; displayName: string; password: string }) => req<{ ok: true }>('POST', '/auth/setup', b),
  login: (username: string, password: string) => req<{ ok: true }>('POST', '/auth/login', { username, password }),
  logout: () => req('POST', '/auth/logout'),

  // Eigenes Konto
  saveProfile: (p: { name?: string; emoji?: string; color?: string }) => req<{ user: User; member: Member }>('PUT', '/me/profile', p),
  finishOnboarding: () => req<User>('POST', '/me/onboarded'),
  changePassword: (current: string, next: string) => req('PUT', '/me/password', { current, next }),
  sessions: () => req<SessionInfo[]>('GET', '/me/sessions'),
  revokeSession: (id: string) => req('DELETE', `/me/sessions/${id}`),
  createToken: (name: string) => req<{ token: string; id: string }>('POST', '/me/tokens', { name }),

  // Erinnerungen (Push)
  saveReminders: (r: ReminderPrefs) => req<User>('PUT', '/me/reminders', r),
  pushKey: () => req<{ publicKey: string }>('GET', '/push/key'),
  pushDevices: () => req<PushDevice[]>('GET', '/push/subscriptions'),
  addPushDevice: (sub: PushSubscriptionJSON) => req<PushDevice>('POST', '/push/subscriptions', sub),
  removePushDevice: (id: string) => req('DELETE', `/push/subscriptions/${id}`),
  testPush: () => req<{ sent: number; total: number }>('POST', '/push/test'),

  // Benutzerverwaltung (nur Admin)
  users: () => req<User[]>('GET', '/users'),
  addUser: (u: UserInput) => req<User>('POST', '/users', u),
  updateUser: (id: string, u: Partial<UserInput>) => req<User>('PATCH', `/users/${id}`, u),
  deleteUser: (id: string) => req('DELETE', `/users/${id}`),
  revokeUser: (id: string) => req('POST', `/users/${id}/revoke`),

  // Familie & Einstellungen
  settings: () => req<Settings>('GET', '/settings'),
  saveSettings: (s: DeepPartial<Settings>) => req<Settings>('PUT', '/settings', s),
  members: () => req<Member[]>('GET', '/members'),
  addMember: (m: Omit<Member, 'id'>) => req<Member>('POST', '/members', m),
  updateMember: (id: string, m: Partial<Member>) => req<Member>('PATCH', `/members/${id}`, m),
  deleteMember: (id: string) => req('DELETE', `/members/${id}`),
  uploadPhoto: async (id: string, photo: Blob) => {
    const res = await fetch(`/api/members/${id}/photo`, { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': photo.type }, body: photo });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? `HTTP ${res.status}`, data);
    return data as Member;
  },
  deletePhoto: (id: string) => req<Member>('DELETE', `/members/${id}/photo`),

  // Kalender
  calendars: () => req<CalendarSource[]>('GET', '/calendars'),
  addCalendar: (c: CalendarInput) => req<CalendarSource>('POST', '/calendars', c),
  updateCalendar: (id: string, c: Partial<CalendarSource>) => req<CalendarSource>('PATCH', `/calendars/${id}`, c),
  deleteCalendar: (id: string) => req('DELETE', `/calendars/${id}`),
  testCalendar: (url: string) => req<FeedTestResult>('POST', '/calendars/test', { url }),
  refreshCalendars: () => req('POST', '/calendars/refresh'),
  events: (from: Date, to: Date) =>
    req<CalendarEvent[]>('GET', `/events?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`),
  addEvent: (e: EventInput) => req<LocalEvent>('POST', '/events', e),
  updateEvent: (id: string, e: Partial<EventInput>) => req<LocalEvent>('PATCH', `/events/${id}`, e),
  deleteEvent: (id: string) => req('DELETE', `/events/${id}`),
  /** Ein Vorkommen einer Serie auslassen bzw. wiederherstellen (date = YYYY-MM-DD) */
  skipOccurrence: (id: string, date: string) => req<LocalEvent>('POST', `/events/${id}/skip`, { date }),
  unskipOccurrence: (id: string, date: string) => req<LocalEvent>('DELETE', `/events/${id}/skip/${date}`),

  // Zwei-Wege-Sync (Google, Microsoft, iCloud/CalDAV)
  syncStatus: () => req<SyncStatus>('GET', '/sync/status'),
  syncAccounts: () => req<SyncAccount[]>('GET', '/sync/accounts'),
  /** Google/Microsoft: Anmeldung laeuft als Seitenwechsel zum Anbieter und zurueck */
  connectUrl: (p: 'google' | 'microsoft', memberId: string | null) => `/api/sync/oauth/${p}/start?memberId=${encodeURIComponent(memberId ?? '')}`,
  connectCaldav: (b: { memberId: string | null; email: string; password: string; serverUrl?: string }) => req<SyncAccount>('POST', '/sync/caldav', b),
  updateSyncAccount: (id: string, b: { enabled?: Record<string, boolean>; defaultCalendarId?: string }) => req<SyncAccount>('PATCH', `/sync/accounts/${id}`, b),
  refreshSyncAccount: (id: string) => req<SyncAccount>('POST', `/sync/accounts/${id}/refresh`),
  deleteSyncAccount: (id: string) => req('DELETE', `/sync/accounts/${id}`),
  addRemoteEvent: (t: WriteTarget, e: EventInput) => req('POST', '/sync/events', { ...t, ...e }),
  updateRemoteEvent: (ref: RemoteRef, e: EventInput) => req('PATCH', '/sync/events', { ...e, ref }),
  deleteRemoteEvent: (ref: RemoteRef, scope: 'one' | 'series', start: string, allDay: boolean) => req('POST', '/sync/events/delete', { ref, scope, start, allDay }),

  // Stundenplan
  timetables: () => req<Timetable[]>('GET', '/timetables'),
  /** `previousValidFrom`: beim Bearbeiten das bisherige „gilt ab“ (ersetzt den alten Plan) */
  saveTimetable: (memberId: string, t: Omit<Timetable, 'memberId'> & { previousValidFrom?: string | null }) => req<Timetable>('PUT', `/timetables/${memberId}`, t),
  /** Nur einen Plan loeschen (validFrom: Datum oder null = Plan ohne Startdatum) */
  deleteTimetable: (memberId: string, validFrom: string | null) => req('DELETE', `/timetables/${memberId}?validFrom=${validFrom ?? ''}`),

  // Aufgaben & Listen
  todos: () => req<Todo[]>('GET', '/todos'),
  /** `duplicate`: stand schon offen auf der Einkaufsliste – nichts Neues angelegt */
  addTodo: (t: Partial<Todo> & { title: string; list: TodoList }) => req<Todo & { duplicate?: true }>('POST', '/todos', t),
  updateTodo: (id: string, t: Partial<Todo>) => req<Todo>('PATCH', `/todos/${id}`, t),
  /** Karte im Termin: Ort ⇒ Koordinaten (null = nicht gefunden / Karte aus) */
  geo: (q: string) => req<{ lat: number | null; lon: number | null }>('GET', `/geo?q=${encodeURIComponent(q)}`),
  rankSeen: (memberId: string, index: number) => req<{ seen: number }>('POST', `/todos/stars/${memberId}/seen`, { index }),
  backupStatus: () => req<BackupStatus>('GET', '/admin/backup'),
  stars: () => req<Record<string, StarCount>>('GET', '/todos/stars'),
  deleteTodo: (id: string) => req('DELETE', `/todos/${id}`),
  clearDone: (list: TodoList) => req('POST', '/todos/clear-done', { list }),

  // Suche
  search: (q: string) => req<SearchResult>('GET', `/search?q=${encodeURIComponent(q)}`),

  // Essensplaner
  meals: (from: string, to: string) => req<Meal[]>('GET', `/meals?from=${from}&to=${to}`),
  setMeal: (date: string, slot: MealSlot, title: string) => req('PUT', `/meals/${date}/${slot}`, { title }),
};
