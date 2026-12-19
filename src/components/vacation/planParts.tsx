// Bausteine der Planen-Seite: Datumstexte, Datum links neben der Karte, „Eintragen für …“ (Elternteil oder gemeinsam)
import type { Member } from '../../../shared/types';
import { memberLabel } from '../../../shared/initial';
import { weekday } from '../../../shared/zone';

const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const MONTHS = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
];
export const short = (d: string) => `${WD[weekday(d) - 1]} ${Number(d.slice(8))}.${Number(d.slice(5, 7))}.`;
export const range = (a: string, b: string) => (a === b ? short(a) : `${short(a)} – ${short(b)}`);
export const dm = (d: string) => `${Number(d.slice(8))}.${Number(d.slice(5, 7))}.`;
export const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;

/** Urlaub eintragen: Formular vorbelegt; memberIds leer = gemeinsam (ganze Familie) */
export type AddFor = ((from: string, to: string, memberIds?: string[]) => void) | null;

/** Datum links neben einer Karte (Tag groß, Monat klein) */
export function DateCol({ day }: { day: string }) {
  return (
    <div className="feed-date" aria-hidden>
      <b>{Number(day.slice(8))}.</b>
      <span>{MONTHS[Number(day.slice(5, 7)) - 1]!.slice(0, 3)}</span>
    </div>
  );
}

/** Eintragen für: je Elternteil ein Knopf (nichts vorausgewählt; der Vorschlag steht im Text) und „Gemeinsam“ (beide mit den Kindern) */
/** blocked = Eltern, die in dieser Zeit auf Dienstreise sind: nicht wählbar (und damit auch nicht „Gemeinsam“) */
export function WhoPick({
  parents,
  add,
  from,
  to,
  blocked = [],
}: {
  parents: Member[];
  add: AddFor;
  from: string;
  to: string;
  blocked?: string[];
}) {
  if (!add) return null;
  const when = range(from, to);
  if (!parents.length)
    return (
      <button type="button" className="btn sm" onClick={() => add(from, to)} aria-label={`Urlaub ${when} eintragen`}>
        Eintragen
      </button>
    );
  return (
    <div className="who-pick" role="group" aria-label={`Urlaub ${when} eintragen für`}>
      {parents.map((p) => (
        <button
          key={p.id}
          type="button"
          className="btn ghost sm"
          onClick={() => add(from, to, [p.id])}
          disabled={blocked.includes(p.id)}
          aria-label={`${p.name} ${when} eintragen`}
        >
          {memberLabel(p)}
        </button>
      ))}
      <button
        type="button"
        className="btn ghost sm"
        onClick={() => add(from, to, [])}
        disabled={blocked.length > 0}
        aria-label={`Gemeinsam ${when} eintragen`}
      >
        Gemeinsam
      </button>
    </div>
  );
}
