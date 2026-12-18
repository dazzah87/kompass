import { useApp } from '../ctx';
import { CalendarView } from './calendar';
import { ErrorBoundary } from './ErrorBoundary';
import { ContactsView, HomeView, SettingsView, StartView, VacationView } from './lazy';
import { ChoresView } from './lazy';
import { ListsView } from './todos/ListsView';

/** Inhalt rechts neben der Leiste: der gewählte Bereich, mit eigener Fehlergrenze */
export function MainBody() {
  const { view, settings, goHome } = useApp();
  // abgeschaltet (alte Adresse, Lesezeichen): Kalender statt leerer Seite – ist auch er aus, die Startseite
  const Fallback = settings.features.calendar ? CalendarView : StartView;
  return (
    <div className="main-body">
      {/* Absturz in einem Bereich: nur dieser zeigt „Neu laden“, Leiste und Kopfzeile bleiben (key: neuer Bereich = neuer Versuch) */}
      <ErrorBoundary key={view} area={view} onHome={goHome}>
        {view === 'start' && <StartView />}
        {view === 'calendar' && <Fallback />}
        {view === 'school' && <CalendarView />}
        {view === 'chores' && (settings.features.chores ? <ChoresView /> : <Fallback />)}
        {view === 'lists' && (settings.features.lists ? <ListsView /> : <Fallback />)}
        {view === 'vacation' && (settings.features.vacation ? <VacationView /> : <Fallback />)}
        {view === 'contacts' && (settings.features.contacts ? <ContactsView /> : <Fallback />)}
        {view === 'home' && (settings.features.home ? <HomeView /> : <Fallback />)}
        {view === 'settings' && <SettingsView />}
      </ErrorBoundary>
    </div>
  );
}
