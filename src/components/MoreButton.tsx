// iPhone: „Mehr“ unten rechts. Ohne weitere Bereiche direkt zu den Einstellungen; sonst ein Menü mit den Bereichen,
// die nicht mehr in die Leiste passen (z. B. Essen, Urlaub, Nummern) und den Einstellungen.
import { useState } from 'react';
import { Settings as Gear } from 'lucide-react';
import { useApp } from '../ctx';
import type { NavItem } from './nav';
import { Popover } from './ui';

export function MoreButton({ extra, dot }: { extra: NavItem[]; dot: boolean }) {
  const { view, go } = useApp();
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const active = view === 'settings' || extra.some((x) => x.v === view);
  const pick = (v: NavItem['v']) => { setMenu(null); go(v); };
  return (
    <>
      <button className={`nav-btn only-compact${active ? ' active' : ''}${dot ? ' has-dot' : ''}`} aria-haspopup={extra.length ? 'menu' : undefined}
        onClick={(e) => (extra.length ? setMenu(e.currentTarget) : go('settings'))}>
        <Gear size={26} strokeWidth={active ? 2.3 : 1.9} /><span className="nav-label">Mehr</span>
      </button>
      {menu && (
        <Popover anchor={menu} onClose={() => setMenu(null)} up>
          <div role="menu" aria-label="Mehr">
            {extra.map(({ v, label, icon: Icon }) => (
              <button key={v} role="menuitem" className={`menu-item${view === v ? ' on' : ''}`} onClick={() => pick(v)}><Icon size={20} /> {label}</button>
            ))}
            <button role="menuitem" className={`menu-item${view === 'settings' ? ' on' : ''}`} onClick={() => pick('settings')}>
              <Gear size={20} /> Einstellungen{dot && <span className="dot" aria-label="Hinweis" />}
            </button>
          </div>
        </Popover>
      )}
    </>
  );
}
