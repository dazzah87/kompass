// Rahmen einer Kachel der Startseite: Kopf mit Symbol und Name (antippen öffnet den Bereich), darunter der Inhalt.
// Kompakte Startseite (Gerät: Anzeige → Startseite): nur der Kopf mit `line` als Kurzfassung, ohne Inhalt.
// Hat ein Bereich gerade nichts zu zeigen (`idle`), schrumpft die Kachel ebenso auf eine leise Zeile und rückt ans Ende.
import { createContext, useContext, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { useApp } from '../../ctx';
import type { NavItem } from '../nav';
import { staleText, type TileQuery } from '../../lib/start';

/** Tafel-Startseite: Bereiche stehen dort immer als eine Zeile (wie „Kompakt“) */
export const ShortTiles = createContext(false);

/** plain: Kopf ohne Sprung in einen Bereich (z. B. Wetter, das keinen eigenen Bereich hat) */
/** q: Abfrage der Kachel – solange sie nichts hat, „Lädt …“ bzw. „nicht erreichbar“ statt eines leeren Inhalts
 *  (sonst stünde am Wand-iPad „Alles erledigt“, obwohl nur das Laden scheiterte) */
/** idle: Kurzsatz, wenn der Bereich gerade nichts hat („nichts geplant“) – erst, wenn geladen ist */
export function Tile(props: { item: NavItem; plain?: boolean; line?: ReactNode; idle?: string; q?: TileQuery; children: ReactNode }) {
  const { item, plain, q } = props;
  const waiting = q !== undefined && q.data === undefined;
  const idle = waiting ? undefined : props.idle;
  const line = waiting ? '…' : (idle ?? props.line);
  const children = waiting ? <Calm>{q.isError ? 'Gerade nicht erreichbar' : 'Lädt …'}</Calm> : props.children;
  const { go, prefs } = useApp();
  const Icon = item.icon;
  const stale = q ? staleText(q) : null;
  const row = useContext(ShortTiles);
  const short = idle !== undefined || ((row || prefs.start === 'compact') && line !== undefined);
  const head = (
    <>
      <Icon size={20} aria-hidden />
      <h2>{item.label}</h2>
      {stale && <span className="st-stale">{stale}</span>}
      {short && <span className="st-line-val">{line}</span>}
      {!plain && <ChevronRight size={20} className="st-go" aria-hidden />}
    </>
  );
  return (
    <section className={`st-tile st-${item.v}${short ? ' short' : ''}${idle !== undefined ? ' idle' : ''}`} aria-label={item.label}>
      {plain ? (
        <div className="st-head">{head}</div>
      ) : (
        <button type="button" className="st-head" onClick={() => go(item.v)}>
          {head}
        </button>
      )}
      {!short && <div className="st-body">{children}</div>}
    </section>
  );
}

/** Leiser Satz, wenn eine Kachel nichts zu zeigen hat */
export const Calm = ({ children }: { children: ReactNode }) => <p className="st-calm">{children}</p>;
