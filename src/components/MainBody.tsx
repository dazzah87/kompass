import { useApp } from '../ctx';
import { CalendarView } from './calendar';
import { ErrorBoundary } from './ErrorBoundary';
import { ContactsView, HomeView, SettingsView, StartView, VacationView } from './lazy';
import { ChoresView } from './lazy';
import { ListsView } from './todos/ListsView';

/** Inhalt rechts neben der Leiste: der gewählte Bereich, mit eigener Fehlergrenze */
export function MainBody() {
  const { view, settings, goHome } = useApp();
  return (
    <div className="main-body">
      {/* Absturz in einem Bereich: nur dieser zeigt „Neu laden“, Leiste und Kopfzeile bleiben (key: neuer Bereich = neuer Versuch) */}
      <ErrorBoundary key={view} area={view} onHome={goHome}>
        {view === 'start' && <StartView />}
        {(view === 'calendar' || view === 'school') && <CalendarView />}
        {/* abgeschaltet (alte Adresse, Lesezeichen): Kalender statt leerer Seite */}
        {view === 'chores' && (settings.features.chores ? <ChoresView /> : <CalendarView />)}
        {view === 'lists' && (settings.features.lists ? <ListsView /> : <CalendarView />)}
        {view === 'vacation' && (settings.features.vacation ? <VacationView /> : <CalendarView />)}
        {view === 'contacts' && (settings.features.contacts ? <ContactsView /> : <CalendarView />)}
        {view === 'home' && (settings.features.home ? <HomeView /> : <CalendarView />)}
        {view === 'settings' && <SettingsView />}
      </ErrorBoundary>
    </div>
  );
}
