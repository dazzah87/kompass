// Details einer Nummer (rechts neben der Liste bzw. am iPhone im Fenster): Nummer mit Hörer-Symbol (kein Anruf-Knopf),
// 5 W-Fragen bei 112/110, Sprechzeiten je Tag (heute nur farbig hervorgehoben) mit Telefonsprechstunde und Hinweisen, Adresse, Webseite, Notiz.
import { Fragment } from 'react';
import { ExternalLink, Pencil, Phone } from 'lucide-react';
import { contactIcon, emergencyGuide, websiteLabel, type Contact } from '../../../shared/contacts';
import { DAY_LONG, dayIndex, fmtSlots, groupWeek, hasHours } from '../../../shared/contactHours';

/** „8:00–12:00 · 14:00–18:00 · nur Termin“: umbrechen nur zwischen den Teilen, nie mitten in einer Uhrzeit */
const Parts = ({ text }: { text: string }) => <>{text.split(' · ').map((p, i) => <Fragment key={i}>{i > 0 && ' · '}<span className="ct-nw">{p}</span></Fragment>)}</>;

function Hours({ c, now }: { c: Contact; now: Date }) {
  const today = dayIndex(now);
  const open = hasHours(c.openHours);
  const days = open ? c.openHours.map((d, i) => ({ i, text: [fmtSlots(d.slots), d.note].filter(Boolean).join(' · ') })).filter((d) => d.text || d.i === today) : [];
  const phone = groupWeek(c.phoneHours);
  return (
    <section className="ct-box ct-hours">
      {open && <h4>Sprechzeiten</h4>}
      {open && (
        <table><tbody>
          {days.map((d) => (
            <tr key={d.i} className={d.i === today ? 'today' : undefined} aria-current={d.i === today ? 'date' : undefined}>
              <th scope="row">{DAY_LONG[d.i]}</th><td><Parts text={d.text || 'geschlossen'} /></td>
            </tr>
          ))}
        </tbody></table>
      )}
      {phone.length > 0 && <><h4>Telefonsprechstunde</h4><table><tbody>{phone.map((p) => <tr key={p.label}><th scope="row">{p.label}</th><td><Parts text={p.text} /></td></tr>)}</tbody></table></>}
      {c.hours && <><h4>{open || phone.length ? 'Hinweise' : 'Sprechzeiten'}</h4><p className="ct-pre">{c.hours}</p></>}
    </section>
  );
}

/** inSheet: im Fenster (iPhone) steht der Name schon als Fenstertitel */
function Guide({ steps }: { steps: [string, string][] }) {
  return (
    <section className="ct-box ct-guide">
      <h4>Beim Anruf: Die 5 W-Fragen</h4>
      <ol>{steps.map(([q, hint]) => <li key={q}><b>{q}</b><span>{hint}</span></li>)}</ol>
    </section>
  );
}

export function ContactDetail({ c, now, onEdit, inSheet }: { c: Contact; now: Date; onEdit?: () => void; inSheet?: boolean }) {
  const times = hasHours(c.openHours) || hasHours(c.phoneHours) || !!c.hours;
  const guide = emergencyGuide(c);
  return (
    <div className="ct-detail">
      <div className="ct-head">
        <span className="ct-ico" aria-hidden>{contactIcon(c)}</span>
        <div className="grow">
          {!inSheet && <h2>{c.name}</h2>}
          <div className="ct-tel"><span className="ct-tel-ico" aria-label="Telefon"><Phone size={16} /></span><span className="ct-num">{c.phone}</span></div>
        </div>
        {onEdit && <button type="button" className="btn ghost icon" onClick={onEdit} aria-label="Ändern"><Pencil size={20} /></button>}
      </div>
      <div className={`ct-body${times ? '' : ' single'}`}>
        {guide && <Guide steps={guide} />}
        {times && <Hours c={c} now={now} />}
        {(c.address || c.website) && (
          <div className="ct-side">
            {c.address && <section className="ct-box"><h4>Adresse</h4><p className="ct-pre">{c.address}</p></section>}
            {c.website && (
              <section className="ct-box"><h4>Webseite</h4>
                <a className="ct-web" href={c.website} target="_blank" rel="noopener noreferrer">{websiteLabel(c.website)} <ExternalLink size={16} aria-hidden /></a>
              </section>
            )}
          </div>
        )}
        {c.note && <section className="ct-box ct-note"><h4>Notiz</h4><p>{c.note}</p></section>}
      </div>
    </div>
  );
}
