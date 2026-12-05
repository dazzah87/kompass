// Eine Nummer eintragen oder ändern (Fenster). Prüfung wie am Server (shared/contacts.ts).
import { useState } from 'react';
import { CONTACT_KINDS, CONTACT_LABEL, parseContact, type Contact, type ContactKind } from '../../../shared/contacts';
import { familyApi } from '../../apiFamily';
import { useApp } from '../../ctx';
import { CONTACT_KEYS, useFamilyMutation } from '../../hooks';
import { Modal, MultiMemberPicker } from '../ui';
import { errMsg, Seg } from './common';

export function ContactForm({ contact, onClose }: { contact: Contact | null; onClose: () => void }) {
  const { members } = useApp();
  const [f, setF] = useState({ kind: contact?.kind ?? 'doctor' as ContactKind, name: contact?.name ?? '', phone: contact?.phone ?? '', note: contact?.note ?? '', memberIds: contact?.memberIds ?? [] });
  const [err, setErr] = useState('');
  const add = useFamilyMutation(familyApi.addContact, CONTACT_KEYS);
  const update = useFamilyMutation(familyApi.updateContact, CONTACT_KEYS);
  const submit = () => {
    const v = parseContact(f, members.map((m) => m.id));
    if (typeof v === 'string') return setErr(v);
    const done = { onSuccess: onClose, onError: (e: unknown) => setErr(errMsg(e)) };
    if (contact) update.mutate([contact.id, v], done);
    else add.mutate([v], done);
  };
  return (
    <Modal title={contact ? 'Nummer ändern' : 'Nummer eintragen'} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <div className="field"><label>Art</label>
          <Seg value={f.kind} options={CONTACT_KINDS.map((k) => [k, CONTACT_LABEL[k]] as [ContactKind, string])} onChange={(kind) => setF({ ...f, kind })} />
        </div>
        <div className="field"><input autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Name, z. B. Kinderarzt Dr. Muster" maxLength={80} aria-label="Name" /></div>
        <div className="field"><input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="Telefon, z. B. 030 123 456" inputMode="tel" maxLength={30} aria-label="Telefon" /></div>
        <div className="field"><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Notiz, z. B. Sprechzeiten, Sekretariat" maxLength={160} aria-label="Notiz" /></div>
        <div className="field"><label>Für wen? (optional)</label><MultiMemberPicker members={members} value={f.memberIds} onChange={(memberIds) => setF({ ...f, memberIds })} /></div>
        {err && <div className="note err">{err}</div>}
        <div className="row sp">
          <span />
          <div className="row">
            <button type="button" className="btn ghost" onClick={onClose}>Abbrechen</button>
            <button type="submit" className="btn">Speichern</button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
