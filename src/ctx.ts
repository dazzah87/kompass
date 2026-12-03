import { createContext, useContext } from 'react';
import type { CalView, CalendarEvent, Member, Settings, TodoList, User } from '../shared/types';
import type { DevicePrefs } from './lib/prefs';

export type View = 'calendar' | 'chores' | 'lists' | 'meals' | 'settings';
export type EventDraft = { start: Date; allDay?: boolean; memberIds?: string[] };
export type Toast = { text: string; undo?: () => void };

export interface AppCtx {
  me: User;
  members: Member[];
  settings: Settings;
  /** Einstellungen nur fuer dieses Geraet */
  prefs: DevicePrefs;
  setPrefs: (p: Partial<DevicePrefs>) => void;
  /** Darf Familie/Kalender/Einstellungen verwalten (Admin oder Elternteil) */
  canManage: boolean;
  isAdmin: boolean;
  /** Schmales Display (iPhone) */
  compact: boolean;
  /** Aktiver Personen-Filter. Leer = alle. */
  filter: string[];
  toggleFilter: (id: string) => void;
  clearFilter: () => void;
  view: View;
  go: (view: View) => void;
  /** Zur Startansicht: Kalender, heute, alle Personen */
  goHome: () => void;
  /** school = Stundenplan statt Kalender (ein Knopfdruck in der Kopfzeile) */
  cal: { anchor: Date; mode: CalView; school: boolean };
  setCal: (p: Partial<{ anchor: Date; mode: CalView; school: boolean }>) => void;
  openEvent: (e: CalendarEvent | EventDraft) => void;
  quickAdd: (list: TodoList) => void;
  openSearch: () => void;
  /** Kurze Meldung unten, optional mit "Rueckgaengig" */
  toast: (t: Toast) => void;
}

export const Ctx = createContext<AppCtx | null>(null);
export const useApp = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('AppCtx fehlt');
  return c;
};

/** Passt ein Eintrag zum Personen-Filter? Familien-Eintraege (ohne Person) sind immer sichtbar. */
export function matches(filter: string[], who: string | null | string[]): boolean {
  const ids = Array.isArray(who) ? who : who === null ? [] : [who];
  return filter.length === 0 || ids.length === 0 || ids.some((id) => filter.includes(id));
}
