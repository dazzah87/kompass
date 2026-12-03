import { createContext, useContext } from 'react';
import type { CalView, CalendarEvent, Member, Settings, TodoList, User } from '../shared/types';
import type { WeekStart } from './lib/date';
import type { DevicePrefs } from './lib/prefs';

export type View = 'calendar' | 'chores' | 'lists' | 'meals' | 'settings';
export type EventDraft = { start: Date; allDay?: boolean; memberId?: string | null };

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
  weekStart: WeekStart;
  /** Aktiver Personen-Filter. Leer = alle. */
  filter: string[];
  toggleFilter: (id: string) => void;
  clearFilter: () => void;
  view: View;
  go: (view: View) => void;
  cal: { anchor: Date; mode: CalView };
  setCal: (p: Partial<{ anchor: Date; mode: CalView }>) => void;
  openEvent: (e: CalendarEvent | EventDraft) => void;
  quickAdd: (list: TodoList) => void;
  openSearch: () => void;
}

export const Ctx = createContext<AppCtx | null>(null);
export const useApp = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('AppCtx fehlt');
  return c;
};

/** Familien-Eintraege (ohne Person) sind immer sichtbar. */
export const matches = (filter: string[], memberId: string | null) =>
  filter.length === 0 || memberId === null || filter.includes(memberId);
