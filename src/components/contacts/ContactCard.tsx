// Eine Karte in „Lokales“: Name, Stand („bis 11:30 offen“), die Zeiten von heute und die Nummer – das Wichtigste ohne Antippen.
// Farbiger Rand links zeigt den Stand (offen grün, später Messing, zu grau). Antippen öffnet die Details (Eltern: ohne Details das Formular).
import { ChevronRight } from 'lucide-react';
import { hasDetails, type Contact } from '../../../shared/contacts';
import { openStatus, statusText, todayHours, weekdays, hasHours } from '../../../shared/contactHours';

export function ContactCard({ c, now, onOpen }: { c: Contact; now: Date; onOpen?: () => void }) {
  const st = openStatus(c.openHours, now);
  const today = todayHours(c.openHours, now);
  // Zeiträume bleiben zusammen und brechen nur am „&“ um
  const meta = today ? (
    <>
      Heute{' '}
      {today.split(' & ').map((t, i) => (
        <span key={i}>
          {i > 0 && ' & '}
          <span className="ct-nw">{t}</span>
        </span>
      ))}
    </>
  ) : hasHours(weekdays(c.openHours)) ? (
    'Heute keine Sprechzeit'
  ) : (
    c.note.split('\n')[0]
  );
  const inner = (
    <>
      <span className="ct-card-top">
        <b>{c.name}</b>
        {hasDetails(c) && <ChevronRight size={18} className="ct-chev" aria-label="Details" />}
      </span>
      {st && <span className={`ct-status ${st.kind}`}>{statusText(st)}</span>}
      {meta && <span className="ct-card-meta">{meta}</span>}
      <span className="ct-card-num">{c.phone}</span>
    </>
  );
  const cls = `ct-card s-${st?.kind ?? 'none'}`;
  return onOpen ? (
    <button type="button" className={`${cls} press`} onClick={onOpen}>
      {inner}
    </button>
  ) : (
    <div className={cls}>{inner}</div>
  );
}
