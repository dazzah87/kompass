// iPhone: „Mehr“ unten rechts. Ohne weitere Bereiche direkt zu den Einstellungen; sonst ein Menü mit den Bereichen,
// die nicht mehr in die Leiste passen (z. B. Essen, Urlaub, Nummern) und den Einstellungen.
import { Ellipsis, Settings as Gear } from 'lucide-react';
import { useApp } from '../ctx';
import { usePopoverAnchor } from '../hooks';
import type { NavItem } from './nav';
import { Popover } from './overlays';

export function MoreButton({ extra, dot }: { extra: NavItem[]; dot: boolean }) {
  const { view, go } = useApp();
  const menu = usePopoverAnchor();
  const active = view === 'settings' || extra.some((x) => x.v === view);
  const Icon = extra.length ? Ellipsis : Gear;
  const pick = (v: NavItem['v']) => {
    menu.close();
    go(v);
  };
  return (
    <>
      <button
        className={`nav-btn only-compact${active ? ' active' : ''}${dot ? ' has-dot' : ''}`}
        aria-expanded={extra.length ? !!menu.anchor : undefined}
        onPointerDown={menu.onPointerDown}
        onClick={(e) => (extra.length ? menu.toggle(e) : go('settings'))}
      >
        <Icon size={28} strokeWidth={active ? 2.3 : 1.9} />
        <span className="nav-label">Mehr</span>
      </button>
      {menu.anchor && (
        <Popover anchor={menu.anchor} onClose={menu.close} up>
          <div role="group" aria-label="Mehr">
            {extra.map(({ v, label, icon: Icon }) => (
              <button key={v} className={`menu-item${view === v ? ' on' : ''}`} onClick={() => pick(v)}>
                <Icon size={20} /> {label}
              </button>
            ))}
            <button className={`menu-item${view === 'settings' ? ' on' : ''}`} onClick={() => pick('settings')}>
              <Gear size={20} /> Einstellungen{dot && <span className="dot" aria-label="Hinweis" />}
            </button>
          </div>
        </Popover>
      )}
    </>
  );
}
