import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CircleCheckBig, ListTodo, Phone, Plus, RefreshCw, ShoppingBasket, CalendarPlus } from 'lucide-react';
import { startOfDay } from 'date-fns';
import { api } from '../api';
import { usePopoverAnchor, useProblems, useTimetables } from '../hooks';
import { useApp } from '../ctx';
import { COMPACT_SLOTS, navItems } from './nav';
import { requestNewContact } from '../lib/newContact';
import { MoreButton } from './MoreButton';
import { CompassMark } from './CompassMark';
import { KidDayButton } from './todos/KidDayButton';
import { Popover } from './overlays';
import { errMsg } from './settings/common';
import { useTapGuard } from '../hooks/taps';
import { listOn } from '../../shared/features';

export function Sidebar() {
  const { view, go, goHome, settings, openEvent, quickAdd, canManage, canCreate, toast } = useApp();
  const guard = useTapGuard();
  const problems = useProblems(canManage);
  const plans = useTimetables();
  const qc = useQueryClient();
  const [spin, setSpin] = useState(false);
  const fab = usePopoverAnchor();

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

  const pick = (fn: () => void) => { fab.close(); fn(); };

  return (
    <nav className="side" aria-label="Navigation">
      <button className="logo press" onClick={goHome} aria-label="Startansicht" title="Startansicht"><CompassMark /></button>
      {items.map(({ v, label, icon: Icon }, i) => (
        <button key={v} className={`nav-btn${view === v ? ' active' : ''}${i >= COMPACT_SLOTS ? ' nav-extra' : ''}`} onClick={() => go(v)} aria-current={view === v ? 'page' : undefined}>
          <Icon size={28} strokeWidth={view === v ? 2.3 : 1.9} />
          <span className="nav-label">{label}</span>
        </button>
      ))}
      {/* Wand-iPad: „Mein Tag“ direkt, ohne Umweg über die Aufgaben */}
      <KidDayButton />
      <MoreButton extra={extra} dot={problems.length > 0} />
      <div className="spacer" />
      <button className="side-tool press" onClick={() => void refresh()} aria-label="Aktualisieren"><RefreshCw size={24} className={spin ? 'spin' : ''} /></button>
      {/* iPhone: in Einstellungen, Aufgaben und Listen kein runder Knopf (verdeckt Inhalte; dort gibt es eigene Anlege-Knöpfe) */}
      {/* Wand-iPad: nur nach Eltern-PIN (sonst führte er Kinder nur zur PIN-Abfrage) */}
      {canCreate && <button className={`fab press${['settings', 'chores', 'lists'].includes(view) ? ' fab-off' : ''}`} onPointerDown={fab.onPointerDown} onClick={fab.toggle} aria-label="Neu" aria-expanded={!!fab.anchor}><Plus size={28} strokeWidth={2.6} /></button>}
      {fab.anchor && (
        <Popover anchor={fab.anchor} onClose={fab.close} up>
          <div role="group" aria-label="Neu anlegen">
            {/* Unter „Nummern“ zuerst die Nummer – dort gibt es keinen eigenen Anlege-Knopf mehr */}
            {view === 'contacts' && canManage && <button className="menu-item" onClick={() => pick(requestNewContact)}><Phone size={20} /> Nummer</button>}
            <button className="menu-item" onClick={() => pick(() => openEvent({ start: startOfDay(new Date()) }))}><CalendarPlus size={20} /> Termin</button>
            {listOn(settings, 'chores') && <button className="menu-item" onClick={() => pick(() => quickAdd('chores'))}><CircleCheckBig size={20} /> <span>Aufgabe<small>auf der Tafel, je Person</small></span></button>}
            {listOn(settings, 'todo') && <button className="menu-item" onClick={() => pick(() => quickAdd('todo'))}><ListTodo size={20} /> <span>To-Do<small>auf der Liste, auch für mehrere</small></span></button>}
            {listOn(settings, 'shopping') && <button className="menu-item" onClick={() => pick(() => quickAdd('shopping'))}><ShoppingBasket size={20} /> Einkauf</button>}
          </div>
        </Popover>
      )}
    </nav>
  );
}
