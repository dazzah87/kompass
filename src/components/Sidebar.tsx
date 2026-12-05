import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Apple, Backpack, Plane, Settings as Gear, CalendarDays, CircleCheckBig, ClipboardList, ListTodo, Plus, RefreshCw, ShoppingBasket, CalendarPlus } from 'lucide-react';
import { api } from '../api';
import { useProblems, useTimetables } from '../hooks';
import { useApp, type View } from '../ctx';
import { CompassMark } from './CompassMark';
import { KidDayButton } from './todos/KidDayButton';
import { Popover } from './ui';

export function Sidebar() {
  const { view, go, goHome, settings, openEvent, quickAdd, canManage, isAdmin } = useApp();
  const problems = useProblems(canManage, isAdmin);
  const plans = useTimetables();
  const qc = useQueryClient();
  const [spin, setSpin] = useState(false);
  const [fab, setFab] = useState<HTMLElement | null>(null);

  const items: { v: View; label: string; icon: typeof CalendarDays }[] = [
    // Reihenfolge: erst Geplantes (Kalender = Startansicht, Stundenplan), dann Erledigen (Aufgaben, Listen)
    { v: 'calendar', label: 'Kalender', icon: CalendarDays },
    // Stundenplan: sichtbar, sobald einer eingetragen ist (Eltern sehen ihn immer, um einen anzulegen)
    ...(canManage || (plans.data?.length ?? 0) > 0 ? [{ v: 'school' as View, label: 'Stundenplan', icon: Backpack }] : []),
    { v: 'chores', label: 'Aufgaben', icon: CircleCheckBig },
    { v: 'lists', label: 'Listen', icon: ClipboardList },
    // Essensplaner: nur sichtbar, wenn eingeschaltet (Einstellungen → Allgemein). Code bleibt fuer spaeter.
    ...(settings.features.mealPlanner ? [{ v: 'meals' as View, label: 'Essen', icon: Apple }] : []),
    // Urlaubsansicht: Jahresüberblick zum Planen – nur, wenn eingeschaltet (Einstellungen → Allgemein)
    ...(settings.features.vacation ? [{ v: 'vacation' as View, label: 'Urlaub', icon: Plane }] : []),
  ];

  const refresh = async () => {
    setSpin(true);
    try { await api.refreshCalendars(); await qc.invalidateQueries(); } finally { setTimeout(() => setSpin(false), 600); }
  };

  const pick = (fn: () => void) => { setFab(null); fn(); };

  return (
    <nav className="side" aria-label="Navigation">
      <button className="logo press" onClick={goHome} aria-label="Startansicht" title="Startansicht"><CompassMark /></button>
      {items.map(({ v, label, icon: Icon }) => (
        <button key={v} className={`nav-btn${view === v ? ' active' : ''}`} onClick={() => go(v)}>
          <Icon size={26} strokeWidth={view === v ? 2.3 : 1.9} />
          <span className="nav-label">{label}</span>
        </button>
      ))}
      {/* Wand-iPad: „Mein Tag“ direkt, ohne Umweg über die Aufgaben */}
      <KidDayButton />
      <button className={`nav-btn only-compact${view === 'settings' ? ' active' : ''}${problems.length ? ' has-dot' : ''}`} onClick={() => go('settings')}>
        <Gear size={26} strokeWidth={view === 'settings' ? 2.3 : 1.9} /><span className="nav-label">Mehr</span>
      </button>
      <div className="spacer" />
      <button className="side-tool press" onClick={() => void refresh()} aria-label="Aktualisieren"><RefreshCw size={22} className={spin ? 'spin' : ''} /></button>
      <button className={`fab press${view === 'settings' ? ' hide-on-settings' : ''}`} onClick={(e) => setFab(e.currentTarget)} aria-label="Neu"><Plus size={30} strokeWidth={2.6} /></button>
      {fab && (
        <Popover anchor={fab} onClose={() => setFab(null)} up>
          <button className="menu-item" onClick={() => pick(() => openEvent({ start: new Date() }))}><CalendarPlus size={20} /> Termin</button>
          <button className="menu-item" onClick={() => pick(() => quickAdd('chores'))}><CircleCheckBig size={20} /> Aufgabe</button>
          <button className="menu-item" onClick={() => pick(() => quickAdd('todo'))}><ListTodo size={20} /> To-Do</button>
          {settings.features.mealPlanner && <button className="menu-item" onClick={() => pick(() => quickAdd('shopping'))}><ShoppingBasket size={20} /> Einkauf</button>}
        </Popover>
      )}
    </nav>
  );
}
