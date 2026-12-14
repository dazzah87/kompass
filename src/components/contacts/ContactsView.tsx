// Wichtige Nummern als Liste mit Details: links Notfall (mit Nummer), Ärzte, Schule & Kita … mit „bis 11:30 offen“ und Pfeil,
// rechts die Details des gewählten Eintrags (am iPhone im Fenster). Für alle sichtbar (auch Wand-iPad), Eltern ändern
// über den Stift in den Details bzw. Antippen eines Eintrags ohne Details. Oben neue Nummern und Vorschläge (110, 112, 116 117, Apotheken-Notdienst).
import { useState } from 'react';
import { ChevronRight, Plus } from 'lucide-react';
import { CONTACT_LABEL, CONTACT_PRESETS, contactIcon, detailName, groupContacts, hasDetails, type Contact } from '../../../shared/contacts';
import { openStatus, statusText } from '../../../shared/contactHours';
import { familyApi } from '../../apiFamily';
import { useApp } from '../../ctx';
import { CONTACT_KEYS, useContacts, useFamilyMutation, useMedia, useNow, useTapGuard } from '../../hooks';
import { Modal } from '../ui';
import { ContactDetail } from './ContactDetail';
import { ContactForm } from './ContactForm';

const digits = (s: string) => s.replace(/\D/g, '');

function Row({ c, now, selected, onOpen }: { c: Contact; now: Date; selected: boolean; onOpen?: () => void }) {
  const details = hasDetails(c);
  const st = openStatus(c.openHours, now);
  const inner = (
    <>
      <span className="ct-ico" aria-hidden>{contactIcon(c)}</span>
      <span className="ct-main">
        <b>{c.name}</b>
        {st && <span className={`ct-status ${st.kind}`}>{statusText(st)}</span>}
        {(!details || c.kind === 'emergency') && <span className="ct-row-num">{c.phone}</span>}
      </span>
      {details && <ChevronRight size={20} className="ct-chev" aria-label="Details" />}
    </>
  );
  const cls = `ct-row${selected ? ' sel' : ''}`;
  return onOpen
    ? <button type="button" className={`${cls} press`} onClick={onOpen} aria-current={selected || undefined}>{inner}</button>
    : <div className={cls}>{inner}</div>;
}

export function ContactsView() {
  const { canManage } = useApp();
  const contacts = useContacts();
  const list = contacts.data ?? [];
  const now = useNow(60_000);
  const wide = useMedia('(min-width: 761px)');
  const [edit, setEdit] = useState<Contact | 'new' | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [sheet, setSheet] = useState<string | null>(null); // iPhone: Details im Fenster
  const add = useFamilyMutation(familyApi.addContact, CONTACT_KEYS);
  const presets = CONTACT_PRESETS.filter((p) => !list.some((c) => digits(c.phone) === digits(p.phone)));
  // Doppel-Tipp: jeder Vorschlag nur einmal unterwegs, bis die Liste neu geladen ist
  const guard = useTapGuard();
  const takePreset = (p: (typeof presets)[number]) => {
    if (guard.take(p.phone)) add.mutate([p], { onSettled: () => guard.release(p.phone) });
  };
  const groups = groupContacts(list);
  const withDetails = groups.flatMap(([, items]) => items).filter(hasDetails);
  const shown = withDetails.find((c) => c.id === pick) ?? withDetails[0] ?? null;
  const sheetC = list.find((c) => c.id === sheet && hasDetails(c)) ?? null;
  const open = (c: Contact) => (hasDetails(c) ? (wide ? setPick(c.id) : setSheet(c.id)) : canManage ? setEdit(c) : undefined);
  if (contacts.isPending) return <div className="empty">Lade …</div>;
  return (
    <div className="contacts">
      {canManage && (
        <div className="contacts-bar">
          <button type="button" className="btn" onClick={() => setEdit('new')}><Plus size={20} /> Nummer eintragen</button>
          {presets.map((p) => (
            <button key={p.phone} type="button" className="btn ghost" onClick={() => takePreset(p)} aria-label={`Vorschlag übernehmen: ${p.name}`}>
              <Plus size={16} /> <span>{contactIcon(p)} {p.name} <span className="ct-nobreak">({p.phone})</span></span>
            </button>
          ))}
        </div>
      )}
      {!groups.length
        ? (
          <div className="card contacts-empty">
            <p className="empty">Noch keine Nummern eingetragen.</p>
            {!canManage && <p className="hint">Eltern tragen sie hier ein (am Wand-iPad nach der Eltern-PIN).</p>}
          </div>
        )
        : (
          <div className="ct-split">
            <nav className="ct-list" aria-label="Nummern">
              {groups.map(([kind, items]) => (
                <section key={kind} className={`ct-group ${kind}`}>
                  <h3>{CONTACT_LABEL[kind]}</h3>
                  {items.map((c) => (
                    <Row key={c.id} c={c} now={now} selected={wide && shown?.id === c.id}
                      onOpen={hasDetails(c) || canManage ? () => open(c) : undefined} />
                  ))}
                </section>
              ))}
            </nav>
            {wide && (
              <div className="ct-pane">
                {shown
                  ? <ContactDetail c={shown} now={now} onEdit={canManage ? () => setEdit(shown) : undefined} />
                  : <p className="empty">Einträge mit Sprechzeiten, Adresse oder Webseite zeigen hier ihre Details.</p>}
              </div>
            )}
          </div>
        )}
      {!wide && sheetC && (
        <Modal title={detailName(sheetC)} onClose={() => setSheet(null)}>
          <ContactDetail c={sheetC} now={now} inSheet onEdit={canManage ? () => { setSheet(null); setEdit(sheetC); } : undefined} />
        </Modal>
      )}
      {edit && <ContactForm contact={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </div>
  );
}
