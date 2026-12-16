// Notfall als Zugabe oben in „Lokales“: eine schmale Zeile mit Emoji + Nummer, Antippen zeigt die Details (bei 110/112 die 5 W-Fragen).
import { hasDetails, type Contact } from '../../../shared/contacts';
import { emergencyEmoji } from '../../../shared/contactGlyph';

/** canEdit: Eltern öffnen einen Eintrag ohne Details direkt im Formular (wie in der Liste) */
type Props = { sos: Contact[]; selected?: string; canEdit: boolean; onOpen: (c: Contact) => void };

/** Eine schmale Zeile oben: je Nummer eine kleine Pille mit Emoji und Nummer (der Name steht für Vorlesen und in den Details) */
export function EmergencyStrip({ sos, selected, canEdit, onOpen }: Props) {
  return (
    <section className="ct-sos-strip" aria-label="Im Notfall">
      {sos.map((c) => (
        <button
          key={c.id}
          type="button"
          className={`ct-sos-pill press${selected === c.id ? ' sel' : ''}`}
          onClick={() => onOpen(c)}
          disabled={!hasDetails(c) && !canEdit}
          aria-label={`${c.name} ${c.phone}`}
          title={c.name}
        >
          <span aria-hidden>{emergencyEmoji(c.name)}</span>
          <b>{c.phone}</b>
        </button>
      ))}
    </section>
  );
}
