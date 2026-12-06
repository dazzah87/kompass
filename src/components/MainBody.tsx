import { useApp } from '../ctx';
import { CalendarView } from './calendar';
import { ErrorBoundary } from './ErrorBoundary';
import { ContactsView, MealPlanner, SettingsView, VacationView } from './lazy';
import { ChoresView } from './todos/ChoresView';
import { ListsView } from './todos/ListsView';

/** Inhalt rechts neben der Leiste: der gewählte Bereich, mit eigener Fehlergrenze */
export function MainBody() {
  const { view, settings, goHome } = useApp();
  return (
    <div className="main-body">
      {/* Absturz in einem Bereich: nur dieser zeigt „Neu laden“, Leiste und Kopfzeile bleiben (key: neuer Bereich = neuer Versuch) */}
      <ErrorBoundary key={view} area={view} onHome={goHome}>
        {(view === 'calendar' || view === 'school') && <CalendarView />}
        {view === 'chores' && <ChoresView />}
        {view === 'lists' && <ListsView />}
        {view === 'meals' && (settings.features.mealPlanner ? <MealPlanner /> : <CalendarView />)}
        {view === 'vacation' && (settings.features.vacation ? <VacationView /> : <CalendarView />)}
        {view === 'contacts' && (settings.features.contacts ? <ContactsView /> : <CalendarView />)}
        {view === 'settings' && <SettingsView />}
      </ErrorBoundary>
    </div>
  );
}
