// Eine Zeile der Wichtigen Nummern: Name, Stand („bis 11:30 offen“), bei Notfall oder ohne Details die Nummer, Pfeil bei Details.
// Notfall erscheint als Kachel oben mit eigenem Symbol (Polizei ≠ Feuerwehr …); sonst steht das Symbol nur einmal an der Kategorie.
import { ChevronRight } from 'lucide-react';
import { hasDetails, type Contact } from '../../../shared/contacts';
import { emergencyEmoji } from '../../../shared/contactGlyph';
import { openStatus, statusText } from '../../../shared/contactHours';

export function ContactRow({ c, now, selected, onOpen }: { c: Contact; now: Date; selected: boolean; onOpen?: () => void }) {
  const details = hasDetails(c);
  const st = openStatus(c.openHours, now);
  const inner = (
    <>
      {c.kind === 'emergency' && (
        <span className="ct-tile sm k-emergency ct-emoji" aria-hidden>
          {emergencyEmoji(c.name)}
        </span>
      )}
      <span className="ct-main">
        <b>{c.name}</b>
        {st && <span className={`ct-status ${st.kind}`}>{statusText(st)}</span>}
        {(!details || c.kind === 'emergency') && <span className="ct-row-num">{c.phone}</span>}
      </span>
      {details && <ChevronRight size={20} className="ct-chev" aria-label="Details" />}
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
