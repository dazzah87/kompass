// Eine Nummer eintragen, ändern oder löschen (Fenster, direkt unter „Nummern“). Prüfung wie am Server (shared/contacts.ts).
// Kategorie als Knöpfe zum Umbrechen (sieben passen nicht in eine Zeile). Sprechzeiten und Telefonsprechstunde je Wochentag (WeekEditor), dazu Webseite; „Für wen?“ entfällt (alle gehen zu denselben Ärzten).
import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { hasHours } from '../../../shared/contactHours';
import { CONTACT_KINDS, CONTACT_LABEL, parseContact, type Contact, type ContactKind } from '../../../shared/contacts';
import { KIND_GLYPH } from '../../../shared/contactGlyph';
import { GlyphIcon } from './Glyph';
import { familyApi } from '../../apiFamily';
import { useApp } from '../../ctx';
import { CONTACT_KEYS, useFamilyMutation } from '../../hooks';
import { Modal, FieldGroup } from '../ui';
import { WeekEditor } from './WeekEditor';
import { errMsg } from '../../lib/mutationErrors';

type Form = Omit<Contact, 'id'>;
const empty: Form = {
  kind: 'doctor',
  name: '',
  phone: '',
  note: '',
  memberIds: [],
  hours: '',
  address: '',
  icon: '',
  openHours: [],
  phoneHours: [],
  website: '',
  fullName: '',
};

/** kind: Kategorie für eine neue Nummer vorwählen (der gerade gewählte Reiter) */
export function ContactForm({ contact, kind, onClose }: { contact: Contact | null; kind?: ContactKind; onClose: () => void }) {
  const { toast } = useApp();
  const [f, setF] = useState<Form>(() => (contact ? { ...empty, ...contact } : { ...empty, kind: kind ?? empty.kind }));
  const set = (p: Partial<Form>) => setF((x) => ({ ...x, ...p }));
  const [err, setErr] = useState('');
  const [phoneOpen, setPhoneOpen] = useState(() => hasHours(f.phoneHours));
  const add = useFamilyMutation(familyApi.addContact, CONTACT_KEYS, true);
  const update = useFamilyMutation(familyApi.updateContact, CONTACT_KEYS, true);
  const del = useFamilyMutation(familyApi.deleteContact, CONTACT_KEYS, true);
  const submit = () => {
    const v = parseContact(f);
    if (typeof v === 'string') return setErr(v);
    const done = { onSuccess: onClose, onError: (e: unknown) => setErr(errMsg(e)) };
    if (contact) update.mutate([contact.id, v], done);
    else add.mutate([v], done);
  };
  // Löschen ohne Rückfrage, dafür „Rückgängig“ (legt die Nummer mit allen Angaben neu an)
  const remove = (c: Contact) => {
    const { id: _id, ...data } = c;
    del.mutate([c.id], {
      onSuccess: () => {
        onClose();
        toast({ text: `„${c.name}“ gelöscht`, undo: () => add.mutate([data]) });
      },
      onError: (e) => setErr(errMsg(e)),
    });
  };
  return (
    <Modal title={contact ? 'Nummer ändern' : 'Nummer eintragen'} onClose={onClose} wide>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <FieldGroup label="Kategorie">
          <div className="ct-kinds" role="radiogroup" aria-label="Kategorie">
            {CONTACT_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={f.kind === k}
                className={`chip-btn k-${k}${f.kind === k ? ' on' : ''}`}
                onClick={() => set({ kind: k })}
              >
                <GlyphIcon glyph={KIND_GLYPH[k]} size={16} /> {CONTACT_LABEL[k]}
              </button>
            ))}
          </div>
        </FieldGroup>
        <div className="field">
          <input
            data-autofocus={!contact || undefined}
            value={f.name}
            onChange={(e) => set({ name: e.target.value })}
            placeholder="Name für die Liste, z. B. Kinderarzt"
            maxLength={80}
            aria-label="Name"
          />
        </div>
        <div className="field">
          <input
            value={f.fullName}
            onChange={(e) => set({ fullName: e.target.value })}
            placeholder="Ausführlicher Name für die Details, z. B. Kinderarztpraxis Dr. Muster (optional)"
            maxLength={120}
            aria-label="Ausführlicher Name"
          />
        </div>
        <div className="field">
          <input
            value={f.phone}
            onChange={(e) => set({ phone: e.target.value })}
            placeholder="Telefon, z. B. 030 123 456"
            inputMode="tel"
            maxLength={30}
            aria-label="Telefon"
          />
        </div>
        <div className="field">
          <input
            value={f.website}
            onChange={(e) => set({ website: e.target.value })}
            placeholder="Webseite, z. B. praxis-muster.de (optional)"
            inputMode="url"
            autoCapitalize="none"
            maxLength={200}
            aria-label="Webseite"
          />
        </div>
        <FieldGroup label="Sprechzeiten (optional)">
          <WeekEditor label="Sprechzeiten" value={f.openHours} onChange={(openHours) => set({ openHours })} />
        </FieldGroup>
        {phoneOpen ? (
          <FieldGroup label="Telefonsprechstunde">
            <WeekEditor label="Telefonsprechstunde" value={f.phoneHours} onChange={(phoneHours) => set({ phoneHours })} />
          </FieldGroup>
        ) : (
          <div className="field">
            <button type="button" className="btn ghost" onClick={() => setPhoneOpen(true)}>
              <Plus size={16} /> Telefonsprechstunde
            </button>
          </div>
        )}
        <div className="field">
          <label htmlFor="ct-hours">Weitere Hinweise zu den Zeiten (optional)</label>
          <textarea
            id="ct-hours"
            rows={2}
            value={f.hours}
            onChange={(e) => set({ hours: e.target.value })}
            placeholder={'z. B. Akutsprechstunde ohne Termin 8–9 Uhr'}
            maxLength={300}
          />
        </div>
        <div className="field">
          <label htmlFor="ct-address">Adresse (optional)</label>
          <textarea
            id="ct-address"
            rows={2}
            value={f.address}
            onChange={(e) => set({ address: e.target.value })}
            placeholder={'z. B. Musterstraße 1\n12345 Musterstadt'}
            maxLength={160}
          />
        </div>
        <div className="field">
          <input
            value={f.note}
            onChange={(e) => set({ note: e.target.value })}
            placeholder="Notiz, z. B. Sekretariat, Vertretung"
            maxLength={160}
            aria-label="Notiz"
          />
        </div>
        {err && (
          <div className="note err" role="alert">
            {err}
          </div>
        )}
        <div className="row sp">
          {contact ? (
            <button type="button" className="btn ghost" onClick={() => remove(contact)}>
              <Trash2 size={20} /> Löschen
            </button>
          ) : (
            <span />
          )}
          <div className="row">
            <button type="button" className="btn ghost" onClick={onClose}>
              Abbrechen
            </button>
            <button type="submit" className="btn">
              Speichern
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
