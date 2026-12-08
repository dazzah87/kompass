import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CircleCheckBig, ListTodo, Plus, RefreshCw, ShoppingBasket, CalendarPlus } from 'lucide-react';
import { startOfDay } from 'date-fns';
import { api } from '../api';
import { useProblems, useTimetables } from '../hooks';
import { useApp } from '../ctx';
import { COMPACT_SLOTS, navItems } from './nav';
import { MoreButton } from './MoreButton';
import { CompassMark } from './CompassMark';
import { KidDayButton } from './todos/KidDayButton';
import { Popover } from './ui';
import { errMsg } from './settings/common';
import { useTapGuard } from '../hooks/taps';

export function Sidebar() {
  const { view, go, goHome, settings, openEvent, quickAdd, canManage, canCreate, isAdmin, toast } = useApp();
  const guard = useTapGuard();
  const problems = useProblems(canManage, isAdmin);
  const plans = useTimetables();
  const qc = useQueryClient();
  const [spin, setSpin] = useState(false);
  const [fab, setFab] = useState<HTMLElement | null>(null);

  const items = navItems(settings, canManage || (plans.data?.length ?? 0) > 0);
  const extra = items.slice(COMPACT_SLOTS);

  // Doppel-Tipp startet keinen zweiten Abruf; scheitert er (Server weg), sagt ein Hinweis es
  const refresh = async () => {
    if (!guard.take('refresh')) return;
    setSpin(true);
    try { await api.refreshCalendars(); await qc.invalidateQueries(); } catch (e) { toast({ text: `Aktualisieren klappt gerade nicht – ${errMsg(e)}` }); } finally {
      guard.release('refresh');
      setTimeout(() => setSpin(false), 600);
    }
  };

  const pick = (fn: () => void) => { setFab(null); fn(); };

  return (
    <nav className="side" aria-label="Navigation">
      <button className="logo press" onClick={goHome} aria-label="Startansicht" title="Startansicht"><CompassMark /></button>
      {items.map(({ v, label, icon: Icon }, i) => (
        <button key={v} className={`nav-btn${view === v ? ' active' : ''}${i >= COMPACT_SLOTS ? ' nav-extra' : ''}`} onClick={() => go(v)} aria-current={view === v ? 'page' : undefined}>
          <Icon size={26} strokeWidth={view === v ? 2.3 : 1.9} />
          <span className="nav-label">{label}</span>
        </button>
      ))}
      {/* Wand-iPad: „Mein Tag“ direkt, ohne Umweg über die Aufgaben */}
      <KidDayButton />
      <MoreButton extra={extra} dot={problems.length > 0} />
      <div className="spacer" />
      <button className="side-tool press" onClick={() => void refresh()} aria-label="Aktualisieren"><RefreshCw size={22} className={spin ? 'spin' : ''} /></button>
      {/* iPhone: in Einstellungen, Aufgaben und Listen kein runder Knopf (verdeckt Inhalte; dort gibt es eigene Anlege-Knöpfe) */}
      {/* Wand-iPad: nur nach Eltern-PIN (sonst führte er Kinder nur zur PIN-Abfrage) */}
      {canCreate && <button className={`fab press${['settings', 'chores', 'lists'].includes(view) ? ' fab-off' : ''}`} onClick={(e) => setFab(e.currentTarget)} aria-label="Neu" aria-haspopup="menu"><Plus size={30} strokeWidth={2.6} /></button>}
      {fab && (
        <Popover anchor={fab} onClose={() => setFab(null)} up>
          <div role="menu" aria-label="Neu anlegen">
            <button role="menuitem" className="menu-item" onClick={() => pick(() => openEvent({ start: startOfDay(new Date()) }))}><CalendarPlus size={20} /> Termin</button>
            <button role="menuitem" className="menu-item" onClick={() => pick(() => quickAdd('chores'))}><CircleCheckBig size={20} /> Aufgabe</button>
            <button role="menuitem" className="menu-item" onClick={() => pick(() => quickAdd('todo'))}><ListTodo size={20} /> To-Do</button>
            {settings.features.shopping && <button role="menuitem" className="menu-item" onClick={() => pick(() => quickAdd('shopping'))}><ShoppingBasket size={20} /> Einkauf</button>}
          </div>
        </Popover>
      )}
    </nav>
  );
}
