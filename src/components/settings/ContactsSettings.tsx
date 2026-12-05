// Reiter „Nummern“ (Eltern): Ärzte, Schule/Kita, Notfall eintragen, ändern, löschen (mit Rückgängig); Vorschläge übernehmen.
import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { CONTACT_ICON, CONTACT_PRESETS, groupContacts, type Contact } from '../../../shared/contacts';
import { useApp } from '../../ctx';
import { familyApi } from '../../apiFamily';
import { CONTACT_KEYS, useContacts, useFamilyMutation } from '../../hooks';
import { Card } from './common';
import { ContactForm } from './ContactForm';

export function ContactsSettings() {
  const { toast } = useApp();
  const contacts = useContacts();
  const list = contacts.data ?? [];
  const [edit, setEdit] = useState<Contact | 'new' | null>(null);
  const add = useFamilyMutation(familyApi.addContact, CONTACT_KEYS);
  const del = useFamilyMutation(familyApi.deleteContact, CONTACT_KEYS);
  const presets = CONTACT_PRESETS.filter((p) => !list.some((c) => c.phone.replace(/\D/g, '') === p.phone.replace(/\D/g, '')));
  const remove = (c: Contact) => {
    const { id: _id, ...data } = c;
    del.mutate([c.id], { onSuccess: () => toast({ text: `„${c.name}“ gelöscht`, undo: () => add.mutate([data]) }) });
  };
  return (
    <Card title="Wichtige Nummern" hint="Ärzte, Schule & Kita, Notfall – alle sehen sie unter „Nummern“, auch am Wand-iPad. Bleiben auf eurem Rechner.">
      {groupContacts(list).map(([kind, items]) => items.map((c) => (
        <div key={c.id} className="set-row contact-row">
          <button type="button" className="grow contact-edit press" onClick={() => setEdit(c)} aria-label={`„${c.name}“ bearbeiten`}>
            <b>{CONTACT_ICON[kind]} {c.name}</b><span className="hint">{c.phone}{c.note ? ` · ${c.note}` : ''}</span>
          </button>
          <button type="button" className="icon-btn press" onClick={() => remove(c)} aria-label={`„${c.name}“ löschen`}><Trash2 size={18} /></button>
        </div>
      )))}
      {edit && <ContactForm contact={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
      <div className="row" style={{ flexWrap: 'wrap', marginTop: 10 }}>
        <button type="button" className="btn sm" onClick={() => setEdit('new')}><Plus size={16} /> Nummer eintragen</button>
        {presets.map((p) => (
          <button key={p.phone} type="button" className="btn ghost sm" onClick={() => add.mutate([p])} aria-label={`Vorschlag übernehmen: ${p.name}`}>
            <Plus size={16} /> {p.name} ({p.phone})
          </button>
        ))}
      </div>
    </Card>
  );
}
