// Reiter je Kategorie (mit Anzahl, nur belegte, ab zwei Kategorien) über Liste und Details, kurz beschriftet;
// die Suche (ab SEARCH_FROM Einträgen) steht oben in der Liste.
import { Search, X } from 'lucide-react';
import { CONTACT_LABEL } from '../../../shared/contacts';
import { KIND_GLYPH } from '../../../shared/contactGlyph';
import { GlyphIcon } from './Glyph';
import { CONTACT_SHORT, type ContactCat, type ContactPage } from '../../../shared/contactFilter';

export function ContactCats({ page, onCat }: { page: ContactPage; onCat: (c: ContactCat) => void }) {
  if (!page.cats.length) return null;
  const chip = (k: ContactCat, label: string, count: number) => (
    <button key={k} type="button" title={k === 'all' ? undefined : CONTACT_LABEL[k]} className={`chip-btn k-${k}${page.cat === k ? ' on' : ''}`} aria-pressed={page.cat === k} onClick={() => onCat(k)}>
      {k !== 'all' && <GlyphIcon glyph={KIND_GLYPH[k]} size={16} />}{label} <span className="ct-count">{count}</span>
    </button>
  );
  return (
    <div className="ct-cats" role="group" aria-label="Kategorien">
      {chip('all', 'Alle', page.total)}
      {page.cats.map(([k, count]) => chip(k, CONTACT_SHORT[k], count))}
    </div>
  );
}

export function ContactSearch({ query, onQuery }: { query: string; onQuery: (q: string) => void }) {
  return (
    <label className="ct-search">
      <Search size={20} aria-hidden />
      <input type="search" value={query} onChange={(e) => onQuery(e.target.value)} placeholder="Suchen …" aria-label="Lokales durchsuchen" enterKeyHint="search" autoComplete="off" />
      {query && <button type="button" className="icon-btn" onClick={() => onQuery('')} aria-label="Suche leeren"><X size={20} /></button>}
    </label>
  );
}
