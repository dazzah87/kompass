// Bausteine der Planen-Seite: Datumstexte, Abschnitts-Kopf, „Eintragen“-Knopf
import { CalendarPlus, type LucideIcon } from 'lucide-react';
import { weekday } from '../../../shared/zone';

const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const short = (d: string) => `${WD[weekday(d) - 1]} ${Number(d.slice(8))}.${Number(d.slice(5, 7))}.`;
export const range = (a: string, b: string) => (a === b ? short(a) : `${short(a)} – ${short(b)}`);
export const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;

export type Add = ((from: string, to: string) => void) | null;

/** Abschnitts-Kopf: Symbol in der Farbe aus der Legende, Titel groß, Anzahl als Zahl, darunter eine Zeile Zusammenfassung */
export function PlanHead({ icon: Icon, tone, title, count, sub }: { icon: LucideIcon; tone: string; title: string; count: number; sub?: string }) {
  return (
    <header className={`plan-head ${tone}`}>
      <span className="plan-ico" aria-hidden><Icon size={18} /></span>
      <span className="plan-title"><h3>{title}</h3>{sub && <small>{sub}</small>}</span>
      {count > 0 && <span className="plan-count" aria-label={`${count} Einträge`}>{count}</span>}
    </header>
  );
}

export function AddBtn({ add, from, to, label }: { add: Add; from: string; to: string; label: string }) {
  if (!add) return null;
  return <button type="button" className="btn ghost sm plan-add" onClick={() => add(from, to)} aria-label={label}><CalendarPlus size={16} /> Eintragen</button>;
}
