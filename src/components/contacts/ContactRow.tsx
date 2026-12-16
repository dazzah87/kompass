// Eine Zeile der Wichtigen Nummern: Name, Stand („bis 11:30 offen“), ohne Details die Nummer (Vorwahl abgesetzt), Pfeil bei Details.
// Notfall-Nummern stehen nicht in der Liste, nur in den Details (jede Notfall-Zeile hat Details).
// Zeilen ohne Symbol – das steht nur einmal an der Überschrift der Kategorie (auch bei „Im Notfall“).
import { ChevronRight } from 'lucide-react';
import { hasDetails, type Contact } from '../../../shared/contacts';
import { openStatus, statusText } from '../../../shared/contactHours';
import { formatPhone } from '../../../shared/phone';

export function ContactRow({ c, now, selected, onOpen }: { c: Contact; now: Date; selected: boolean; onOpen?: () => void }) {
  const details = hasDetails(c);
  const st = openStatus(c.openHours, now);
  const inner = (
    <>
      <span className="ct-main">
        <b>{c.name}</b>
        {st && <span className={`ct-status ${st.kind}`}>{statusText(st)}</span>}
        {!details && <span className="ct-row-num">{formatPhone(c.phone)}</span>}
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
