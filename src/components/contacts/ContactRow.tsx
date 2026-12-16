// Eine Zeile der Wichtigen Nummern: Name, Stand („bis 11:30 offen“), bei Notfall oder ohne Details die Nummer, Pfeil bei Details.
// Zeilen ohne Symbol – das steht nur einmal an der Überschrift der Kategorie (auch bei „Im Notfall“).
import { ChevronRight } from 'lucide-react';
import { hasDetails, type Contact } from '../../../shared/contacts';
import { openStatus, statusText } from '../../../shared/contactHours';

export function ContactRow({ c, now, selected, onOpen }: { c: Contact; now: Date; selected: boolean; onOpen?: () => void }) {
  const details = hasDetails(c);
  const st = openStatus(c.openHours, now);
  const inner = (
    <>
      <span className="ct-main">
        <b>{c.name}</b>
        {st && <span className={`ct-status ${st.kind}`}>{statusText(st)}</span>}
        {(!details || c.kind === 'emergency') && <span className="ct-row-num">{c.phone}</span>}
      </span>
      {/* ohne Details ein leerer Platz in Pfeilbreite: so stehen alle Nummern bündig */}
      {details ? <ChevronRight size={20} className="ct-chev" aria-label="Details" /> : <span className="ct-chev-gap" aria-hidden />}
    </>
  );
  const cls = `ct-row${selected ? ' sel' : ''}`;
  return onOpen ? (
    <button type="button" className={`${cls} press`} onClick={onOpen} aria-current={selected || undefined}>
      {inner}
    </button>
  ) : (
    <div className={cls}>{inner}</div>
  );
}
