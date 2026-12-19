import type { SyncAccount, SyncProvider, WriteTarget } from '../../shared/types';

/** Wohin ein neuer Termin geschrieben wird: ein verbundenes Konto oder nur Kompass (target = null). */
export interface TargetOption {
  key: string;
  label: string;
  provider: SyncProvider | null;
  memberId: string | null;
  target: WriteTarget | null;
}

export const LOCAL_KEY = 'local';
export const PROVIDER_NAME: Record<SyncProvider, string> = { google: 'Google', microsoft: 'Outlook', caldav: 'iCloud' };

/** Beschreibbarer Kalender eines Kontos: der eingestellte Standard, sonst der erste beschreibbare. */
export function writableCalendar(a: SyncAccount) {
  const w = a.calendars.filter((c) => c.writable);
  return w.find((c) => c.id === a.defaultCalendarId) ?? w[0] ?? null;
}

/**
 * Konten, in die ich schreiben kann: zuerst meine eigenen, sonst die der gewählten Personen.
 * "Nur in Kompass" steht immer am Ende.
 */
export function targetOptions(accounts: SyncAccount[], myMemberId: string | null, selected: string[]): TargetOption[] {
  const usable = (ids: (string | null)[]) => accounts.filter((a) => ids.includes(a.memberId) && writableCalendar(a));
  const own = myMemberId ? usable([myMemberId]) : [];
  const list = own.length ? own : usable(selected);
  const opts: TargetOption[] = list.map((a) => {
    const cal = writableCalendar(a)!;
    const name = a.provider === 'caldav' && !a.serverUrl?.includes('icloud.com') ? 'CalDAV' : PROVIDER_NAME[a.provider];
    return {
      key: a.id,
      label: `${name} · ${a.email}${a.calendars.filter((c) => c.writable).length > 1 ? ` (${cal.name})` : ''}`,
      provider: a.provider,
      memberId: a.memberId,
      target: { accountId: a.id, calendarId: cal.id },
    };
  });
  return [...opts, { key: LOCAL_KEY, label: 'Nur in Kompass', provider: null, memberId: null, target: null }];
}

/**
 * Vorauswahl: Bei genau einem Konto wird es automatisch genommen.
 * Bei mehreren muss bewusst gewählt werden (null = noch keine Auswahl).
 */
export function preselect(opts: TargetOption[]): string | null {
  const remote = opts.filter((o) => o.target);
  if (remote.length === 0) return LOCAL_KEY;
  if (remote.length === 1) return remote[0]?.key ?? null;
  return null;
}
