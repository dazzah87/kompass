// Rahmen einer Kachel der Startseite: Kopf mit Symbol und Name (antippen öffnet den Bereich), darunter der Inhalt.
import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { useApp } from '../../ctx';
import type { NavItem } from '../nav';

export function Tile({ item, children }: { item: NavItem; children: ReactNode }) {
  const { go } = useApp();
  const Icon = item.icon;
  return (
    <section className={`st-tile st-${item.v}`} aria-label={item.label}>
      <button type="button" className="st-head" onClick={() => go(item.v)}>
        <Icon size={20} aria-hidden />
        <h2>{item.label}</h2>
        <ChevronRight size={20} className="st-go" aria-hidden />
      </button>
      <div className="st-body">{children}</div>
    </section>
  );
}

/** Leiser Satz, wenn eine Kachel nichts zu zeigen hat */
export const Calm = ({ children }: { children: ReactNode }) => <p className="st-calm">{children}</p>;
