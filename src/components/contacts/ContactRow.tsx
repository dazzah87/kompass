// Eine Zeile der Wichtigen Nummern: Symbol, Name, Stand („bis 11:30 offen“), bei Notfall oder ohne Details die Nummer, Pfeil bei Details.
// Notfall erscheint als Kachel oben (gleiches Innenleben, anderes Raster in family.css).
import { ChevronRight } from 'lucide-react';
import { contactIcon, hasDetails, type Contact } from '../../../shared/contacts';
import { openStatus, statusText } from '../../../shared/contactHours';

export function ContactRow({ c, now, selected, onOpen }: { c: Contact; now: Date; selected: boolean; onOpen?: () => void }) {
  const details = hasDetails(c);
  const st = openStatus(c.openHours, now);
  const inner = (
    <>
      <span className="ct-ico" aria-hidden>{contactIcon(c)}</span>
      <span className="ct-main">
        <b>{c.name}</b>
        {st && <span className={`ct-status ${st.kind}`}>{statusText(st)}</span>}
        {(!details || c.kind === 'emergency') && <span className="ct-row-num">{c.phone}</span>}
      </span>
      {details && <ChevronRight size={20} className="ct-chev" aria-label="Details" />}
    </>
  );
  const cls = `ct-row${selected ? ' sel' : ''}`;
  return onOpen
    ? <button type="button" className={`${cls} press`} onClick={onOpen} aria-current={selected || undefined}>{inner}</button>
    : <div className={cls}>{inner}</div>;
}
