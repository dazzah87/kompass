// Wichtige Nummern: Notfall, Ärzte, Schule & Kita – große Anruf-Knöpfe, für alle sichtbar (auch am Wand-iPad).
import { Phone } from 'lucide-react';
import { CONTACT_ICON, CONTACT_LABEL, groupContacts, telHref } from '../../../shared/contacts';
import { useApp } from '../../ctx';
import { useContacts } from '../../hooks';

export function ContactsView() {
  const { members, canManage, go } = useApp();
  const contacts = useContacts();
  const groups = groupContacts(contacts.data ?? []);
  if (contacts.isPending) return <div className="empty">Lade …</div>;
  if (!groups.length) {
    return (
      <div className="card contacts-empty">
        <p className="empty">Noch keine Nummern eingetragen.</p>
        {canManage
          ? <button className="btn" onClick={() => go('settings')}>In den Einstellungen unter „Nummern“ eintragen</button>
          : <p className="hint">Eltern tragen sie in den Einstellungen ein.</p>}
      </div>
    );
  }
  return (
    <div className="contacts">
      {groups.map(([kind, list]) => (
        <section key={kind} className={`contact-group ${kind}`}>
          <h2>{CONTACT_ICON[kind]} {CONTACT_LABEL[kind]}</h2>
          <div className="contact-grid">
            {list.map((c) => (
              <div key={c.id} className="contact-card">
                <div className="grow">
                  <b>{c.name}</b>
                  <span className="contact-phone">{c.phone}</span>
                  {c.note && <small>{c.note}</small>}
                  {c.memberIds.length > 0 && <small className="contact-who">für {c.memberIds.map((id) => members.find((m) => m.id === id)?.name).filter(Boolean).join(', ')}</small>}
                </div>
                <a className="btn call press" href={telHref(c.phone)} aria-label={`${c.name} anrufen`}><Phone size={20} /> Anrufen</a>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
