// Lokales (Nummern in der Nähe): oben Schnellfilter „Jetzt offen“ und Reiter je Kategorie (Gesundheit, Schule & Kita, Ämter, Weitere,
// mit Anzahl), ab SEARCH_FROM Einträgen eine Suche; darunter Karten je Kategorie mit Stand, Zeiten von heute und Nummer.
// Notfall ist die Zugabe: iPad rechts als schmale Spalte, iPhone unter den Karten – immer sichtbar, unabhängig von Filter und Suche.
// Details im Fenster (iPad und iPhone). Für alle sichtbar (auch Wand-iPad); Eltern ändern über den Stift in den Details bzw.
// Antippen eines Eintrags ohne Details; neu über „Neu“ → „Nummer“.
import { useEffect, useState } from 'react';
import { CONTACT_LABEL, detailName, hasDetails, type Contact } from '../../../shared/contacts';
import { KIND_GLYPH } from '../../../shared/contactGlyph';
import { contactPage, type ContactCat } from '../../../shared/contactFilter';
import { useApp } from '../../ctx';
import { useContacts, useNow } from '../../hooks';
import { onNewContact } from '../../lib/newContact';
import { Modal } from '../ui';
import { ContactCard } from './ContactCard';
import { ContactDetail } from './ContactDetail';
import { ContactCats, ContactSearch } from './ContactFilters';
import { ContactForm } from './ContactForm';
import { ContactRow } from './ContactRow';
import { ContactsEmpty } from './ContactsEmpty';
import { GlyphTile } from './Glyph';

/** Leer: Suche ohne Treffer, „Jetzt offen“ ohne Treffer, leerer Reiter oder noch nichts außer Notfall */
const emptyText = (cat: ContactCat, query: string, onlyOpen: boolean, canManage: boolean) =>
  query
    ? `Nichts gefunden für „${query}“.`
    : onlyOpen
      ? 'Gerade hat nichts offen.'
      : `Noch keine Nummern${cat === 'all' ? ' außer Notfall' : ` unter „${CONTACT_LABEL[cat]}“`}.${canManage ? ' Eintragen über das Plus unten → „Nummer“.' : ''}`;

export function ContactsView() {
  const { canManage } = useApp();
  const contacts = useContacts();
  const list = contacts.data ?? [];
  const now = useNow(60_000);
  const [edit, setEdit] = useState<Contact | 'new' | null>(null);
  const [sheet, setSheet] = useState<string | null>(null);
  const [cat, setCat] = useState<ContactCat>('all');
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [query, setQuery] = useState('');
  // Neue Nummer über „Neu“ (Plus) → „Nummer“; oben steht kein eigener Knopf
  useEffect(() => onNewContact(() => setEdit('new')), []);
  const page = contactPage(list, cat, query, now, onlyOpen);
  const sheetC = list.find((c) => c.id === sheet && hasDetails(c)) ?? null;
  const open = (c: Contact) => (hasDetails(c) ? setSheet(c.id) : canManage ? setEdit(c) : undefined);
  const opener = (c: Contact) => (hasDetails(c) || canManage ? () => open(c) : undefined);
  if (contacts.isPending) return <div className="empty">Lade …</div>;
  return (
    <div className="contacts">
      {!list.length && <ContactsEmpty list={list} canManage={canManage} />}
      {list.length > 0 && (
        <>
          <ContactCats page={page} onCat={setCat} onlyOpen={onlyOpen} onOnlyOpen={setOnlyOpen} />
          <div className="ct-layout">
            <div className="ct-main-col" aria-label="Lokales">
              {page.search && <ContactSearch query={query} onQuery={setQuery} />}
              {page.groups.map(([kind, items]) => (
                <section key={kind} className={`ct-group ${kind}`}>
                  {page.cat === 'all' && (
                    <h3>
                      <GlyphTile glyph={KIND_GLYPH[kind]} kind={kind} size="sm" /> {CONTACT_LABEL[kind]}{' '}
                      <span className="ct-cnt">{items.length}</span>
                    </h3>
                  )}
                  <div className="ct-cards">
                    {items.map((c) => (
                      <ContactCard key={c.id} c={c} now={now} onOpen={opener(c)} />
                    ))}
                  </div>
                </section>
              ))}
              {!page.groups.length && (
                <p className="empty ct-none">{emptyText(page.cat, page.search ? query.trim() : '', onlyOpen, canManage)}</p>
              )}
            </div>
            {page.sos.length > 0 && (
              <section className="ct-group emergency ct-sos-panel" aria-label={CONTACT_LABEL.emergency}>
                <h3>
                  <GlyphTile glyph={KIND_GLYPH.emergency} kind="emergency" size="sm" /> Im Notfall
                </h3>
                <div className="ct-rows">
                  {page.sos.map((c) => (
                    <ContactRow key={c.id} c={c} now={now} selected={false} onOpen={opener(c)} />
                  ))}
                </div>
              </section>
            )}
          </div>
        </>
      )}
      {sheetC && (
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
      {edit && <ContactForm contact={edit === 'new' ? null : edit} kind={page.cat === 'all' ? undefined : page.cat} onClose={() => setEdit(null)} />}
    </div>
  );
}
