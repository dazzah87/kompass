// Notfall als Zugabe: Variante A als ruhiger Kasten unter der Liste, Variante B als schmale Leiste oben (Emoji, Nummer, Name).
import { ChevronRight } from 'lucide-react';
import { hasDetails, type Contact } from '../../../shared/contacts';
import { emergencyEmoji } from '../../../shared/contactGlyph';

type Props = { sos: Contact[]; selected?: string; onOpen: (c: Contact) => void };

/** A: „Im Notfall“ als Kasten am Ende der Liste – eine Zeile je Nummer */
export function EmergencyCard({ sos, selected, onOpen }: Props) {
  return (
    <section className="ct-sos-card" aria-label="Im Notfall">
      <h3>Im Notfall</h3>
      {sos.map((c) => (
        <button key={c.id} type="button" className={`ct-sos-line press${selected === c.id ? ' sel' : ''}`} onClick={() => onOpen(c)} disabled={!hasDetails(c)}>
          <span className="ct-sos-emoji" aria-hidden>{emergencyEmoji(c.name)}</span>
          <span className="ct-sos-name">{c.name}</span>
          <b className="ct-sos-num">{c.phone}</b>
          {hasDetails(c) && <ChevronRight size={18} className="ct-chev" aria-label="Details" />}
        </button>
      ))}
    </section>
  );
}

/** B: schmale Leiste oben – Knöpfe so breit wie nötig, umbrechen statt schieben */
export function EmergencyStrip({ sos, selected, onOpen }: Props) {
  return (
    <section className="ct-sos-strip" aria-label="Im Notfall">
      {sos.map((c) => (
        <button key={c.id} type="button" className={`ct-sos-pill press${selected === c.id ? ' sel' : ''}`} onClick={() => onOpen(c)} disabled={!hasDetails(c)}>
          <span aria-hidden>{emergencyEmoji(c.name)}</span>
          {c.phone.replace(/\D/g, '').length <= 3 && <b>{c.phone}</b>}
          <span className="ct-sos-name">{c.name}</span>
        </button>
      ))}
    </section>
  );
}
