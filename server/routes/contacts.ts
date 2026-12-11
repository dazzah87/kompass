// Wichtige Nummern (Ärzte, Schule/Kita, Notfall): alle sehen sie (auch das Wand-iPad), nur Eltern ändern.
import { Hono } from 'hono';
import type { Env } from '../auth.ts';
import { MAX_CONTACTS, parseContact, type Contact } from '../../shared/contacts.ts';
import { getDb, save, uid } from '../store.ts';
import { f, json } from '../validate.ts';
import { bad, manage, notFound, ok } from './util.ts';

const ContactIn = { kind: f.string(), name: f.string(), phone: f.string(), note: f.string(), memberIds: f.strings(), hours: f.string(), address: f.string(), icon: f.string(), website: f.string(), openHours: f.nested<unknown>(), phoneHours: f.nested<unknown>() };
const known = () => getDb().members.map((m) => m.id);

export const contactRoutes = new Hono<Env>()
  .get('/contacts', (c) => c.json(getDb().contacts, 200))

  .post('/contacts', manage, json(ContactIn), (c) => {
    const db = getDb();
    if (db.contacts.length >= MAX_CONTACTS) return bad(c, `Höchstens ${MAX_CONTACTS} Nummern`);
    const r = parseContact(c.req.valid('json'), known());
    if (typeof r === 'string') return bad(c, r);
    const contact: Contact = { id: `ct-${uid()}`, ...r };
    db.contacts.push(contact);
    save('contacts');
    return c.json(contact, 201);
  })

  .patch('/contacts/:id', manage, json(ContactIn), (c) => {
    const contact = getDb().contacts.find((x) => x.id === c.req.param('id'));
    if (!contact) return notFound(c);
    const r = parseContact(c.req.valid('json'), known(), contact);
    if (typeof r === 'string') return bad(c, r);
    Object.assign(contact, r);
    save('contacts');
    return c.json(contact, 200);
  })

  .delete('/contacts/:id', manage, (c) => {
    getDb().contacts = getDb().contacts.filter((x) => x.id !== c.req.param('id'));
    save('contacts');
    return ok(c);
  });
