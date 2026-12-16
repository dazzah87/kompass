// Noch keine Nummer: Hinweis und (nur für Eltern) Vorschläge 110, 112, 116 117, Apotheken-Notdienst – danach keine eigene Leiste mehr.
import { Plus } from 'lucide-react';
import { CONTACT_PRESETS, type Contact } from '../../../shared/contacts';
import { contactGlyph } from '../../../shared/contactGlyph';
import { familyApi } from '../../apiFamily';
import { CONTACT_KEYS, useFamilyMutation, useTapGuard } from '../../hooks';
import { GlyphIcon } from './Glyph';

const digits = (s: string) => s.replace(/\D/g, '');

export function ContactsEmpty({ list, canManage }: { list: Contact[]; canManage: boolean }) {
  const add = useFamilyMutation(familyApi.addContact, CONTACT_KEYS);
  const presets = CONTACT_PRESETS.filter((p) => !list.some((c) => digits(c.phone) === digits(p.phone)));
  // Doppel-Tipp: jeder Vorschlag nur einmal unterwegs, bis die Liste neu geladen ist
  const guard = useTapGuard();
  const take = (p: (typeof presets)[number]) => {
    if (guard.take(p.phone)) add.mutate([p], { onSettled: () => guard.release(p.phone) });
  };
  return (
    <div className="card contacts-empty">
      <p className="empty">Noch keine Nummern eingetragen.</p>
      <p className="hint">
        {canManage ? 'Neue Nummern über das Plus unten → „Nummer“, oder zum Start:' : 'Eltern tragen sie hier ein (am Wand-iPad nach der Eltern-PIN).'}
      </p>
      {canManage && (
        <div className="contacts-bar" role="group" aria-label="Vorschläge">
          {presets.map((p) => (
            <button key={p.phone} type="button" className="btn sm ghost" onClick={() => take(p)} aria-label={`Vorschlag übernehmen: ${p.name}`}>
              <Plus size={16} /> <GlyphIcon glyph={contactGlyph(p)} size={16} />{' '}
              <span>
                {p.name} <span className="ct-nobreak">({p.phone})</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
