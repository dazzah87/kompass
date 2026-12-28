// Details einer Nummer (rechts neben der Liste bzw. am iPhone im Fenster): ausführlicher Name, Telefon über der Adresse (kein Anruf-Knopf),
// 5 W-Fragen bei 112/110, Sprechzeiten je Tag Mo–Fr (Wochenende entfällt, heute nur farbig hervorgehoben) mit Telefonsprechstunde und Hinweisen, Adresse, Webseite, Notiz.
import { Fragment } from 'react';
import { ExternalLink, Pencil } from 'lucide-react';
import { CONTACT_LABEL, detailName, emergencyGuide, websiteLabel, type Contact } from '../../../shared/contacts';
import { formatPhone } from '../../../shared/phone';
import { DAY_LONG, DAY_SHORT, dayIndex, fmtSlots, groupWeek, hasHours, weekdays } from '../../../shared/contactHours';

/** „8:00–12:00 & 14:00–18:00 · nur Termin“: Zeiten bleiben je Zeitraum zusammen und dürfen nur am „&“ umbrechen; ein Zusatz („nur Termin“) steht direkt dahinter (ohne „·“, etwas leiser) */
const Parts = ({ text }: { text: string }) => {
  const [first = '', ...rest] = text.split(' · ');
  const times = /^\d/.test(first) ? first : '';
  const note = (times ? rest : [first, ...rest]).join(' · ');
  return (
    <>
      {times
        .split(' & ')
        .filter(Boolean)
        .map((t, i) => (
          <Fragment key={i}>
            {i > 0 && ' & '}
            <span className="ct-nw">{t}</span>
          </Fragment>
        ))}
      {note && (
        <>
          {' '}
          <span className={times ? 'ct-day-note' : undefined}>{note}</span>
        </>
      )}
    </>
  );
};

function Hours({ c, now }: { c: Contact; now: Date }) {
  const today = dayIndex(now);
  const open = hasHours(weekdays(c.openHours));
  const days = open
    ? weekdays(c.openHours)
        .map((d, i) => ({ i, shut: !d.slots.length, text: [fmtSlots(d.slots), d.note].filter(Boolean).join(' · ') }))
        .filter((d) => d.text || d.i === today)
    : [];
  const phone = groupWeek(c.phoneHours);
  return (
    <section className="ct-box ct-hours">
      {open && <h3>Sprechzeiten</h3>}
      {open && (
        <table>
          <tbody>
            {days.map((d) => (
              <tr
                key={d.i}
                className={d.i === today ? `today${d.shut ? ' shut' : ''}` : undefined}
                aria-current={d.i === today ? 'date' : undefined}
              >
                {/* iPhone zeigt kurz „Mo“ (data-short, contacts.css), damit die Zeiten in eine Zeile passen; vorgelesen wird der ganze Name */}
                <th scope="row" data-short={DAY_SHORT[d.i]} aria-label={DAY_LONG[d.i]}>
                  <span className="ct-day-long">{DAY_LONG[d.i]}</span>
                </th>
                <td>
                  <Parts text={d.text || 'geschlossen'} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {phone.length > 0 && (
        <>
          <h3>Telefonsprechstunde</h3>
          <table>
            <tbody>
              {phone.map((p) => (
                <tr key={p.label}>
                  <th scope="row">{p.label}</th>
                  <td>
                    <Parts text={p.text} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {c.hours && (
        <>
          <h3>{open || phone.length ? 'Hinweise' : 'Sprechzeiten'}</h3>
          <p className="ct-pre">{c.hours}</p>
        </>
      )}
    </section>
  );
}

/** inSheet: im Fenster (iPhone) steht der Name schon als Fenstertitel */
function Guide({ steps }: { steps: [string, string][] }) {
  return (
    <section className="ct-box ct-guide">
      <h3>Beim Anruf: Die 5 W-Fragen</h3>
      <ol>
        {steps.map(([q, hint]) => (
          <li key={q}>
            <b>{q}</b>
            <span>{hint}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function ContactDetail({ c, now, onEdit, inSheet }: { c: Contact; now: Date; onEdit?: () => void; inSheet?: boolean }) {
  const times = hasHours(weekdays(c.openHours)) || hasHours(weekdays(c.phoneHours)) || !!c.hours;
  const guide = emergencyGuide(c);
  // Im Notfall zählt zuerst die Nummer: groß ganz oben statt unter der Anleitung
  const urgent = c.kind === 'emergency';
  const phone = (
    <section className="ct-box">
      <h3>Telefon</h3>
      <p className={`ct-num${urgent ? ' u-fs-2xl' : ''}`}>{formatPhone(c.phone)}</p>
    </section>
  );
  return (
    <div className="ct-detail">
      <div className="ct-head">
        <div className="grow">
          {!inSheet && <h2>{detailName(c)}</h2>}
          <p className="ct-kind">{CONTACT_LABEL[c.kind]}</p>
        </div>
        {onEdit && (
          <button type="button" className="btn ghost icon" onClick={onEdit} aria-label="Ändern">
            <Pencil size={20} />
          </button>
        )}
      </div>
      <div className="ct-body">
        {urgent && phone}
        {guide && <Guide steps={guide} />}
        {times && <Hours c={c} now={now} />}
        {(!urgent || c.address || c.website) && (
          <div className="ct-side">
            {!urgent && phone}
            {c.address && (
              <section className="ct-box">
                <h3>Adresse</h3>
                <p className="ct-pre">{c.address}</p>
              </section>
            )}
            {c.website && (
              <section className="ct-box">
                <h3>Webseite</h3>
                <a className="ct-web" href={c.website} target="_blank" rel="noopener noreferrer">
                  {websiteLabel(c.website)} <ExternalLink size={16} aria-hidden />
                </a>
              </section>
            )}
          </div>
        )}
        {c.note && (
          <section className="ct-box ct-note">
            <h3>Notiz</h3>
            <p>{c.note}</p>
          </section>
        )}
      </div>
    </div>
  );
}
