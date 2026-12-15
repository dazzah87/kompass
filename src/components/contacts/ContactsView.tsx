// Wichtige Nummern, auch bei vielen Einträgen: oben Notfall als Kacheln (immer sichtbar), darunter Reiter je Kategorie
// (Gesundheit, Schule & Kita, Ämter, Weitere, mit Anzahl) und ab SEARCH_FROM Einträgen eine Suche; links die Liste
// mit „bis 11:30 offen“ und Pfeil, rechts die Details (iPhone: Fenster). Für alle sichtbar (auch Wand-iPad), Eltern ändern über
// den Stift in den Details bzw. Antippen eines Eintrags ohne Details; neu über „Neu“ → „Nummer“. Vorschläge (110, 112, 116 117, Apotheken-Notdienst) nur, solange noch keine Nummer eingetragen ist.
import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { CONTACT_LABEL, CONTACT_PRESETS, detailName, hasDetails, type Contact } from '../../../shared/contacts';
import { contactGlyph, KIND_GLYPH } from '../../../shared/contactGlyph';
import { contactPage, type ContactCat } from '../../../shared/contactFilter';
import { familyApi } from '../../apiFamily';
import { useApp } from '../../ctx';
import { CONTACT_KEYS, useContacts, useFamilyMutation, useMedia, useNow, useTapGuard } from '../../hooks';
import { onNewContact } from '../../lib/newContact';
import { Modal } from '../ui';
import { ContactDetail } from './ContactDetail';
import { ContactCats, ContactSearch } from './ContactFilters';
import { ContactForm } from './ContactForm';
import { ContactRow } from './ContactRow';
import { GlyphIcon, GlyphTile } from './Glyph';
import { EmergencyCard, EmergencyStrip } from './Emergency';

/** Vorschau: zwei Layouts zum Vergleichen (localStorage „kompass.ctLayout“ = a|b), fällt nach der Wahl weg */
const LAYOUT = (() => { try { return localStorage.getItem('kompass.ctLayout') === 'b' ? 'b' : 'a'; } catch { return 'a'; } })();

const digits = (s: string) => s.replace(/\D/g, '');
/** Leere Liste: Suche ohne Treffer, leerer Reiter (alle Kategorien stehen immer da) oder noch nichts außer Notfall */
const emptyText = (cat: ContactCat, query: string, canManage: boolean) =>
  query
    ? `Nichts gefunden für „${query}“.`
    : `Noch keine Nummern${cat === 'all' ? ' außer Notfall' : ` unter „${CONTACT_LABEL[cat]}“`}.${canManage ? ' Eintragen über das Plus unten → „Nummer“.' : ''}`;

export function ContactsView() {
  const { canManage } = useApp();
  const contacts = useContacts();
  const list = contacts.data ?? [];
  const now = useNow(60_000);
  const wide = useMedia('(min-width: 761px)');
  const [edit, setEdit] = useState<Contact | 'new' | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [sheet, setSheet] = useState<string | null>(null); // iPhone: Details im Fenster
  const [cat, setCat] = useState<ContactCat>('all');
  const [query, setQuery] = useState('');
  // Neue Nummer über „Neu“ (Plus) → „Nummer“; oben steht kein eigener Knopf mehr
  useEffect(() => onNewContact(() => setEdit('new')), []);
  const add = useFamilyMutation(familyApi.addContact, CONTACT_KEYS);
  const presets = CONTACT_PRESETS.filter((p) => !list.some((c) => digits(c.phone) === digits(p.phone)));
  // Doppel-Tipp: jeder Vorschlag nur einmal unterwegs, bis die Liste neu geladen ist
  const guard = useTapGuard();
  const takePreset = (p: (typeof presets)[number]) => {
    if (guard.take(p.phone)) add.mutate([p], { onSettled: () => guard.release(p.phone) });
  };
  const page = contactPage(list, cat, query);
  const listed = page.groups.flatMap(([, items]) => items).filter(hasDetails);
  // Rechts nur, was zum Reiter passt: angetippt (Liste oder Notfall-Kachel), sonst der erste Eintrag der Liste; Notfall nur unter „Alle“
  const shown =
    [...listed, ...page.sos.filter(hasDetails)].find((c) => c.id === pick) ??
    listed[0] ??
    (page.cat === 'all' ? page.sos.find(hasDetails) : undefined) ??
    null;
  const pickCat = (k: ContactCat) => {
    setCat(k);
    setPick(null);
  };
  const sheetC = list.find((c) => c.id === sheet && hasDetails(c)) ?? null;
  const open = (c: Contact) => (hasDetails(c) ? (wide ? setPick(c.id) : setSheet(c.id)) : canManage ? setEdit(c) : undefined);
  const row = (c: Contact) => (
    <ContactRow
      key={c.id}
      c={c}
      now={now}
      selected={wide && shown?.id === c.id}
      onOpen={hasDetails(c) || canManage ? () => open(c) : undefined}
    />
  );
  if (contacts.isPending) return <div className="empty">Lade …</div>;
  return (
    <div className={`contacts lay-${LAYOUT}`}>
      {!list.length && (
        <div className="card contacts-empty">
          <p className="empty">Noch keine Nummern eingetragen.</p>
          <p className="hint">
            {canManage
              ? 'Neue Nummern über das Plus unten → „Nummer“, oder zum Start:'
              : 'Eltern tragen sie hier ein (am Wand-iPad nach der Eltern-PIN).'}
          </p>
          {/* Vorschläge nur beim allerersten Mal – danach keine eigene Leiste mehr */}
          {canManage && (
            <div className="contacts-bar" role="group" aria-label="Vorschläge">
              {presets.map((p) => (
                <button
                  key={p.phone}
                  type="button"
                  className="btn sm ghost"
                  onClick={() => takePreset(p)}
                  aria-label={`Vorschlag übernehmen: ${p.name}`}
                >
                  <Plus size={16} /> <GlyphIcon glyph={contactGlyph(p)} size={16} />{' '}
                  <span>
                    {p.name} <span className="ct-nobreak">({p.phone})</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {LAYOUT === 'b' && page.sos.length > 0 && <EmergencyStrip sos={page.sos} selected={wide ? shown?.id : undefined} onOpen={open} />}
      {list.length > 0 && (
        <>
          {LAYOUT === 'a' && <ContactCats page={page} onCat={pickCat} />}
          <div className="ct-split">
            <nav className="ct-list" aria-label="Lokal">
              {page.search && <ContactSearch query={query} onQuery={setQuery} />}
              {page.groups.map(([kind, items]) => (
                <section key={kind} className={`ct-group ${kind}`}>
                  {page.cat === 'all' && (
                    <h3>
                      <GlyphTile glyph={KIND_GLYPH[kind]} kind={kind} size="sm" /> {CONTACT_LABEL[kind]}{' '}
                      <span className="ct-cnt">{items.length}</span>
                    </h3>
                  )}
                  <div className="ct-rows">{items.map(row)}</div>
                </section>
              ))}
              {!page.groups.length && <p className="empty ct-none">{emptyText(page.cat, page.search ? query.trim() : '', canManage)}</p>}
              {LAYOUT === 'a' && page.sos.length > 0 && <EmergencyCard sos={page.sos} selected={wide ? shown?.id : undefined} onOpen={open} />}
            </nav>
            {wide && (
              <div className="ct-pane">
                {shown ? (
                  <ContactDetail c={shown} now={now} onEdit={canManage ? () => setEdit(shown) : undefined} />
                ) : (
                  <p className="empty">Einträge mit Sprechzeiten, Adresse oder Webseite zeigen hier ihre Details.</p>
                )}
              </div>
            )}
          </div>
        </>
      )}
      {!wide && sheetC && (
        <Modal title={detailName(sheetC)} onClose={() => setSheet(null)}>
          <ContactDetail
            c={sheetC}
            now={now}
            inSheet
            onEdit={
              canManage
                ? () => {
                    setSheet(null);
                    setEdit(sheetC);
                  }
                : undefined
            }
          />
        </Modal>
      )}
      {edit && (
        <ContactForm
          contact={edit === 'new' ? null : edit}
          kind={page.cat === 'all' ? undefined : page.cat}
          onClose={() => setEdit(null)}
        />
      )}
    </div>
  );
}
