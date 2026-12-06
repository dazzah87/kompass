// Seltener Gebrauchtes (Einstellungen, Stundenplan, Essen, Urlaub, Nummern, „Mein Tag“, Suche, Ersteinrichtung, Wand-iPad-Anleitung) wird erst beim Öffnen geladen (kleineres Startpaket, schneller nach Updates).
// Die App speichert alle Teile trotzdem vorab (Service Worker) – offline geht weiterhin alles.
import { lazy, Suspense, type ComponentProps, type ComponentType } from 'react';

/** Benannten Export einer Datei erst bei Bedarf laden */
function later<P extends object>(load: () => Promise<ComponentType<P>>) {
  const C = lazy(async () => ({ default: await load() }));
  return function Later(props: P) {
    return <Suspense fallback={<div className="empty">Lade …</div>}><C {...(props as ComponentProps<typeof C>)} /></Suspense>;
  };
}

export const SettingsView = later(() => import('./settings').then((m) => m.SettingsView));
export const MealPlanner = later(() => import('./MealPlanner').then((m) => m.MealPlanner));
export const ContactsView = later(() => import('./contacts/ContactsView').then((m) => m.ContactsView));
export const VacationView = later(() => import('./vacation/VacationView').then((m) => m.VacationView));
export const TimetableView = later(() => import('./school/TimetableView').then((m) => m.TimetableView));
export const KidDay = later(() => import('./todos/KidDay').then((m) => m.KidDay));
export const SearchOverlay = later(() => import('./SearchOverlay').then((m) => m.SearchOverlay));
export const Onboarding = later(() => import('./Onboarding').then((m) => m.Onboarding));
export const KioskGuide = later(() => import('./KioskGuide').then((m) => m.KioskGuide));
