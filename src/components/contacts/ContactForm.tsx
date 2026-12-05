// Eine Nummer eintragen, ändern oder löschen (Fenster, direkt unter „Nummern“). Prüfung wie am Server (shared/contacts.ts).
import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { CONTACT_ICONS, CONTACT_KINDS, CONTACT_LABEL, contactIcon, parseContact, type Contact, type ContactKind } from '../../../shared/contacts';
import { familyApi } from '../../apiFamily';
import { useApp } from '../../ctx';
import { CONTACT_KEYS, useFamilyMutation } from '../../hooks';
import { Modal, MultiMemberPicker } from '../ui';
import { errMsg, Seg } from '../settings/common';

type Form = Omit<Contact, 'id'>;
const empty: Form = { kind: 'doctor', name: '', phone: '', note: '', memberIds: [], hours: '', address: '', icon: '' };

export function ContactForm({ contact, onClose }: { contact: Contact | null; onClose: () => void }) {
  const { members, toast } = useApp();
  const [f, setF] = useState<Form>(() => (contact ? { ...empty, ...contact } : empty));
  const set = (p: Partial<Form>) => setF((x) => ({ ...x, ...p }));
  const [err, setErr] = useState('');
  const add = useFamilyMutation(familyApi.addContact, CONTACT_KEYS);
  const update = useFamilyMutation(familyApi.updateContact, CONTACT_KEYS);
  const del = useFamilyMutation(familyApi.deleteContact, CONTACT_KEYS);
  const submit = () => {
    const v = parseContact(f, members.map((m) => m.id));
    if (typeof v === 'string') return setErr(v);
    const done = { onSuccess: onClose, onError: (e: unknown) => setErr(errMsg(e)) };
    if (contact) update.mutate([contact.id, v], done);
    else add.mutate([v], done);
  };
  // Löschen ohne Rückfrage, dafür „Rückgängig“ (legt die Nummer mit allen Angaben neu an)
  const remove = (c: Contact) => {
    const { id: _id, ...data } = c;
    del.mutate([c.id], { onSuccess: () => { onClose(); toast({ text: `„${c.name}“ gelöscht`, undo: () => add.mutate([data]) }); }, onError: (e) => setErr(errMsg(e)) });
  };
  const auto = contactIcon({ ...f, icon: '' });
  return (
    <Modal title={contact ? 'Nummer ändern' : 'Nummer eintragen'} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <div className="field"><label>Art</label>
          <Seg value={f.kind} options={CONTACT_KINDS.map((k) => [k, CONTACT_LABEL[k]] as [ContactKind, string])} onChange={(kind) => set({ kind })} />
        </div>
        <div className="field"><input autoFocus value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="Name, z. B. Kinderarzt Dr. Muster" maxLength={80} aria-label="Name" /></div>
        <div className="field"><input value={f.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="Telefon, z. B. 030 123 456" inputMode="tel" maxLength={30} aria-label="Telefon" /></div>
        <div className="field"><label htmlFor="ct-hours">Sprechzeiten (optional)</label>
          <textarea id="ct-hours" rows={2} value={f.hours} onChange={(e) => set({ hours: e.target.value })} placeholder={'z. B. Mo–Fr 8–12 Uhr\nDi + Do 15–18 Uhr'} maxLength={300} /></div>
        <div className="field"><label htmlFor="ct-address">Adresse (optional)</label>
          <textarea id="ct-address" rows={2} value={f.address} onChange={(e) => set({ address: e.target.value })} placeholder={'z. B. Musterstraße 1\n12345 Musterstadt'} maxLength={160} /></div>
        <div className="field"><input value={f.note} onChange={(e) => set({ note: e.target.value })} placeholder="Notiz, z. B. Sekretariat, Vertretung" maxLength={160} aria-label="Notiz" /></div>
        <div className="field"><label>Symbol</label>
          <div className="icon-pick" role="radiogroup" aria-label="Symbol">
            <button type="button" role="radio" aria-checked={!f.icon} className={`chip-btn${!f.icon ? ' on' : ''}`} onClick={() => set({ icon: '' })}>Auto {auto}</button>
            {CONTACT_ICONS.map((i) => (
              <button key={i} type="button" role="radio" aria-checked={f.icon === i} aria-label={`Symbol ${i}`} className={`chip-btn emoji${f.icon === i ? ' on' : ''}`} onClick={() => set({ icon: i })}>{i}</button>
            ))}
          </div>
        </div>
        <div className="field"><label>Für wen? (optional)</label><MultiMemberPicker members={members} value={f.memberIds} onChange={(memberIds) => set({ memberIds })} /></div>
        {err && <div className="note err">{err}</div>}
        <div className="row sp">
          {contact
            ? <button type="button" className="btn ghost" onClick={() => remove(contact)}><Trash2 size={18} /> Löschen</button>
            : <span />}
          <div className="row">
            <button type="button" className="btn ghost" onClick={onClose}>Abbrechen</button>
            <button type="submit" className="btn">Speichern</button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
