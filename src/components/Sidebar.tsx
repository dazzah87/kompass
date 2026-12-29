import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, RefreshCw, ShoppingBasket } from 'lucide-react';
import { startOfDay } from 'date-fns';
import { api } from '../api';
import { usePopoverAnchor, useProblems, useTimetables } from '../hooks';
import { useApp } from '../ctx';
import { CALENDAR_ENTRY, COMPACT_SLOTS, NAV_ENTRY, navItems, type NavItem } from './nav';
import { requestNewContact } from '../lib/newContact';
import { NavFace } from './NavFace';
import { useNavTab } from '../hooks/navTab';
import { useNeedle } from '../hooks/needle';
import { MoreButton } from './MoreButton';
import { KidDayButton } from './todos/KidDayButton';
import { Popover } from './overlays';
import { errMsg } from '../lib/mutationErrors';
import { useTapGuard } from '../hooks/taps';
import { plusItems, type PlusItem } from './plusMenu';
import { AREA_NAME } from '../lib/areas';
import { requestUpdate } from '../lib/swUpdate';

export function Sidebar() {
  const { view, go, settings, openEvent, quickAdd, canManage, canCreate, toast, prefs, compact } = useApp();
  const guard = useTapGuard();
  const problems = useProblems(canManage);
  const plans = useTimetables();
  const qc = useQueryClient();
  const [spin, setSpin] = useState(false);
  const fab = usePopoverAnchor();

  // Kompass „Start“ ist überall ein Punkt wie die anderen (seit 29.12.2026, vorher am iPad ein größeres Logo mit eigenem Abstand)
  const items = navItems(settings, canManage || (plans.data?.length ?? 0) > 0);
  const extra = items.slice(COMPACT_SLOTS);
  const iconsOnly = prefs.nav === 'compact' && !compact; // dann nennt die Maus den Namen
  const nav = useNavTab(view, `${prefs.nav} ${items.map((i) => i.v).join(' ')}`, !compact);
  useNeedle(
    nav,
    items.findIndex((i) => i.v === view),
    items.length,
  );

  // Doppel-Tipp startet keinen zweiten Abruf; scheitert er (Server weg), sagt ein Hinweis es.
  // Gibt es eine neue Kompass-Version, kommt sie gleich mit (die Seite lädt dann sofort neu).
  const refresh = async () => {
    if (!guard.take('refresh')) return;
    setSpin(true);
    void requestUpdate();
    try {
      await api.refreshCalendars();
      await qc.invalidateQueries();
    } catch (e) {
      toast({ text: `Aktualisieren klappt gerade nicht – ${errMsg(e)}` });
    } finally {
      guard.release('refresh');
      setTimeout(() => setSpin(false), 600);
    }
  };

  const pick = (fn: () => void) => {
    fab.close();
    fn();
  };
  // Symbole wie in der Leiste: jeder Eintrag zeigt das Symbol seines Bereichs (To-Do: „Listen“; Einkauf behält als Ausnahme den Korb)
  const PLUS: Record<PlusItem, { icon: NavItem['icon']; label: string; run: () => void }> = {
    event: { icon: CALENDAR_ENTRY.icon, label: 'Termin', run: () => openEvent({ start: startOfDay(new Date()) }) },
    chores: { icon: NAV_ENTRY.chores.icon, label: 'Aufgabe', run: () => quickAdd('chores') },
    todo: { icon: NAV_ENTRY.lists.icon, label: 'To-Do', run: () => quickAdd('todo') },
    shopping: { icon: ShoppingBasket, label: 'Einkauf', run: () => quickAdd('shopping') },
    contact: {
      icon: NAV_ENTRY.contacts.icon,
      label: AREA_NAME.contacts,
      run: () => {
        go('contacts');
        requestNewContact();
      },
    }, // Formular gehört zur Nummern-Ansicht
  };

  return (
    <nav className="side" aria-label="Navigation" ref={nav}>
      <svg className="nav-tab" aria-hidden>
        <path className="nav-tab-corners" />
        <path className="nav-tab-shape" />
      </svg>
      {items.map(({ v, label, icon }, i) => (
        <button
          key={v}
          className={`nav-btn${view === v ? ' active' : ''}${i >= COMPACT_SLOTS ? ' nav-extra' : ''}`}
          onClick={() => go(v)}
          aria-current={view === v ? 'page' : undefined}
          title={iconsOnly ? label : undefined}
        >
          <NavFace icon={icon} label={label} />
        </button>
      ))}
      {/* Wand-iPad: „Mein Tag“ direkt, ohne Umweg über die Aufgaben */}
      <KidDayButton />
      <MoreButton extra={extra} dot={problems.length > 0} />
      <div className="spacer" />
      <button className="side-tool press" onClick={() => void refresh()} title={iconsOnly ? 'Neu laden' : undefined}>
        <RefreshCw size={24} className={spin ? 'spin' : ''} />
        <span className="nav-label">Neu laden</span>
      </button>
      {/* iPhone: in Einstellungen, Aufgaben und Listen kein runder Knopf (verdeckt Inhalte; dort gibt es eigene Anlege-Knöpfe) */}
      {/* Wand-iPad: nur nach Eltern-PIN (sonst führte er Kinder nur zur PIN-Abfrage) */}
      {canCreate && (
        <button
          className={`fab press${['settings', 'chores', 'lists'].includes(view) ? ' fab-off' : ''}`}
          onPointerDown={fab.onPointerDown}
          onClick={fab.toggle}
          aria-label="Neu"
          aria-expanded={!!fab.anchor}
        >
          <Plus size={28} strokeWidth={2.6} />
        </button>
      )}
      {fab.anchor && (
        <Popover anchor={fab.anchor} onClose={fab.close} up>
          <div role="group" aria-label="Neu anlegen">
            {/* Reihenfolge wie die Leiste (src/components/plusMenu.ts); „Lokales“ nur für Eltern */}
            {plusItems(settings, { contacts: canManage }).map((k) => {
              const { icon: Icon, label, run } = PLUS[k];
              return (
                <button key={k} className="menu-item" onClick={() => pick(run)}>
                  <Icon size={20} /> {label}
                </button>
              );
            })}
          </div>
        </Popover>
      )}
    </nav>
  );
}
