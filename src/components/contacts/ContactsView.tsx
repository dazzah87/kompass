// Wichtige Nummern: Notfall, Ärzte, Schule & Kita – mit Sprechzeiten und Adresse, für alle sichtbar (auch am Wand-iPad).
// Eltern tippen einen Eintrag an, um ihn zu ändern oder zu löschen; oben neue Nummern und Vorschläge (112, 110, 116 117).
import { useRef, useState } from 'react';
import { Clock, MapPin, Pencil, Plus } from 'lucide-react';
import { CONTACT_ICON, CONTACT_LABEL, CONTACT_PRESETS, contactIcon, groupContacts, type Contact } from '../../../shared/contacts';
import { familyApi } from '../../apiFamily';
import { useApp } from '../../ctx';
import { CONTACT_KEYS, useContacts, useFamilyMutation } from '../../hooks';
import { ContactForm } from './ContactForm';

const digits = (s: string) => s.replace(/\D/g, '');

function Details({ c }: { c: Contact }) {
  const { members } = useApp();
  const who = c.memberIds.map((id) => members.find((m) => m.id === id)?.name).filter(Boolean).join(', ');
  return (
    <span className="grow">
      <b>{c.name}</b>
      <span className="contact-phone">{c.phone}</span>
      {c.hours && <span className="contact-line"><Clock size={15} aria-hidden /><span>{c.hours}</span></span>}
      {c.address && <span className="contact-line"><MapPin size={15} aria-hidden /><span>{c.address}</span></span>}
      {c.note && <small>{c.note}</small>}
      {who && <small className="contact-who">für {who}</small>}
    </span>
  );
}

export function ContactsView() {
  const { canManage } = useApp();
  const contacts = useContacts();
  const list = contacts.data ?? [];
  const [edit, setEdit] = useState<Contact | 'new' | null>(null);
  const add = useFamilyMutation(familyApi.addContact, CONTACT_KEYS);
  const presets = CONTACT_PRESETS.filter((p) => !list.some((c) => digits(c.phone) === digits(p.phone)));
  // Doppel-Tipp: jeder Vorschlag nur einmal unterwegs (Ref statt Zustand – greift sofort, vor dem nächsten Zeichnen)
  const adding = useRef(new Set<string>());
  const takePreset = (p: (typeof presets)[number]) => {
    if (adding.current.has(p.phone)) return;
    adding.current.add(p.phone);
    add.mutate([p], { onSettled: () => adding.current.delete(p.phone) });
  };
  const groups = groupContacts(list);
  if (contacts.isPending) return <div className="empty">Lade …</div>;
  return (
    <div className="contacts">
      {canManage && (
        <div className="contacts-bar">
          <button type="button" className="btn" onClick={() => setEdit('new')}><Plus size={18} /> Nummer eintragen</button>
          {presets.map((p) => (
            <button key={p.phone} type="button" className="btn ghost" onClick={() => takePreset(p)} aria-label={`Vorschlag übernehmen: ${p.name}`}>
              <Plus size={16} /> {contactIcon(p)} {p.name} ({p.phone})
            </button>
          ))}
        </div>
      )}
      {!groups.length && (
        <div className="card contacts-empty">
          <p className="empty">Noch keine Nummern eingetragen.</p>
          {!canManage && <p className="hint">Eltern tragen sie hier ein (am Wand-iPad nach der Eltern-PIN).</p>}
        </div>
      )}
      {groups.map(([kind, items]) => (
        <section key={kind} className={`contact-group ${kind}`}>
          <h2>{CONTACT_ICON[kind]} {CONTACT_LABEL[kind]}</h2>
          <div className="contact-grid">
            {items.map((c) => canManage
              ? (
                <button key={c.id} type="button" className="contact-card press" onClick={() => setEdit(c)} title="Ändern">
                  <span className="contact-ico" aria-hidden>{contactIcon(c)}</span><Details c={c} /><Pencil size={18} className="contact-pen" aria-label="ändern" />
                </button>
              )
              : <div key={c.id} className="contact-card"><span className="contact-ico" aria-hidden>{contactIcon(c)}</span><Details c={c} /></div>)}
          </div>
        </section>
      ))}
      {edit && <ContactForm contact={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </div>
  );
}
