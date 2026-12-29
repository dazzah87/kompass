// Seltener Gebrauchtes (Termin-Fenster, Einstellungen, Stundenplan, Essen, Urlaub, Nummern, „Mein Tag“, Suche, Ersteinrichtung, Wand-iPad-Anleitung) wird erst beim Öffnen geladen (kleineres Startpaket, schneller nach Updates).
// Die App speichert alle Teile trotzdem vorab (Service Worker) – offline geht weiterhin alles.
import { lazy, Suspense, useState, type ComponentProps, type ComponentType } from 'react';
import type { Settings } from '../../shared/types';
import { reloadAfterChunkError } from '../lib/swUpdate';

const RELOAD_KEY = 'kompass:chunk-reload';
/** Teil fehlt (neue Version schon aktiv, Seite noch alt) ⇒ neu laden statt Fehleranzeige. true = lädt gerade neu. */
function reloadForNewVersion(): boolean {
  let last: number | null = null;
  try {
    last = Number(sessionStorage.getItem(RELOAD_KEY)) || null;
  } catch {
    /* kein Speicher – dann eben ohne Merker */
  }
  if (!reloadAfterChunkError(Date.now(), last)) return false;
  try {
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    /* s. o. */
  }
  location.reload();
  return true;
}

/** Benannten Export einer Datei erst bei Bedarf laden. `quiet`: beim Laden nichts zeigen (Fenster über der Seite – „Lade …“ stünde sonst unten im Bild) */
function later<P extends object>(load: () => Promise<ComponentType<P>>, quiet = false) {
  let ready: ComponentType<P> | undefined;
  const get = async () => (ready ??= await load());
  const C = lazy(async () => {
    try {
      return { default: await get() };
    } catch (e) {
      if (reloadForNewVersion()) return new Promise<never>(() => undefined); // bis zum Neuladen „Lade …“ zeigen
      throw e;
    }
  });
  function Later(props: P) {
    // schon geladen ⇒ sofort zeigen: über Suspense blitzte auch dann kurz „Lade …“ auf. Beim Einhängen festgelegt, sonst
    // tauschte React die offene Ansicht mitten in der Benutzung aus
    const [Now] = useState(() => ready);
    if (Now) return <Now {...props} />;
    return (
      <Suspense fallback={quiet ? null : <div className="empty">Lade …</div>}>
        <C {...(props as ComponentProps<typeof C>)} />
      </Suspense>
    );
  }
  /** Schon mal holen, ohne etwas zu zeigen. Klappt es nicht, lädt das Öffnen selbst (mit Fehlerbehandlung). */
  Later.preload = () => get().catch(() => undefined);
  return Later;
}

export const SettingsView = later(() => import('./settings').then((m) => m.SettingsView));
// Entwurf Startseite (Kacheln)
export const StartView = later(() => import('./start/StartView').then((m) => m.StartView));
export const ContactsView = later(() => import('./contacts/ContactsView').then((m) => m.ContactsView));
export const HomeView = later(() => import('../addons/music/ui/HomeView').then((m) => m.HomeView));
export const VacationView = later(() => import('./vacation/VacationView').then((m) => m.VacationView));
export const TimetableView = later(() => import('./school/TimetableView').then((m) => m.TimetableView));
export const KidDay = later(() => import('./todos/KidDay').then((m) => m.KidDay));
// samt Auswahl der heutigen Aufgaben (Countdown, Urlaub, Routinen) – nur, wenn „Mein Tag“ offen ist
export const KidDayHost = later(() => import('./todos/KidDayHost').then((m) => m.KidDayHost), true);
export const SearchOverlay = later(() => import('./SearchOverlay').then((m) => m.SearchOverlay));
export const Onboarding = later(() => import('./Onboarding').then((m) => m.Onboarding));
export const KioskGuide = later(() => import('./KioskGuide').then((m) => m.KioskGuide));
// Termin-Fenster (ansehen/bearbeiten): erst beim ersten Antippen – hält das Startpaket unter der Grenze
export const EventModal = later(() => import('./event/EventModal').then((m) => m.EventModal), true);
// Ebenso: Aufgaben-Fenster, Ansicht „Aufgaben“, Wetter (anfangs aus) sowie Anmelden und Ersteinrichtung (nur ohne Login)
export const TodoModal = later(() => import('./todos/TodoModal').then((m) => m.TodoModal), true);
export const ChoresView = later(() => import('./todos/ChoresView').then((m) => m.ChoresView));
export const ListsView = later(() => import('./todos/ListsView').then((m) => m.ListsView));
// PIN-Abfrage: gibt es nur am Wand-iPad
export const PinDialog = later(() => import('./PinDialog').then((m) => m.PinDialog), true);
export const WeatherChip = later(() => import('./header/WeatherChip').then((m) => m.WeatherChip), true);
export const LoginScreen = later(() => import('./Auth').then((m) => m.LoginScreen));
export const SetupScreen = later(() => import('./Auth').then((m) => m.SetupScreen));
// Hinweis „Bereich ausgeblendet“: selten nötig, Prüfung bleibt im Startpaket (AutoHiddenBar.tsx)
export const AutoHiddenPanel = later(() => import('./AutoHiddenPanel').then((m) => m.AutoHiddenPanel), true);

/** Bereiche, die gleich gebraucht werden: nach dem Start in Ruhe nacheinander holen, dann öffnen sie beim ersten Tippen
 *  sofort. Ohne Einstellungen und Musik (groß bzw. selten). Liefert das Abbrechen. */
export function warmUp(f: Settings['features'], wait = 2500): () => void {
  const parts = [
    StartView,
    EventModal,
    f.chores && ChoresView,
    f.chores && TodoModal,
    f.lists && ListsView,
    f.school && TimetableView,
    f.vacation && VacationView,
    f.contacts && ContactsView,
  ].filter((p) => !!p);
  let timer = window.setTimeout(next, wait);
  let stopped = false;
  function next() {
    // eins nach dem anderen mit Pause, damit ein Tippen dazwischen nicht warten muss
    void parts
      .shift()
      ?.preload()
      .then(() => {
        if (!stopped) timer = window.setTimeout(next, 150);
      });
  }
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
