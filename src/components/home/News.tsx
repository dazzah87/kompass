// „Kurz gemeldet“: Läuft der Nachrichtensender, stehen neben bzw. unter dem Player Meldungen zum Thema, das er gerade sendet
// (Überschrift und Kurztext der Redaktion, holt der Kompass-Rechner – server/home/news.ts). Keine Links nach außen.
// Mitlaufende Liste: neueste oben, höchstens 20. Was zum Radio-Thema passt, trägt „Gerade im Radio“ bzw. „Im Radio um …“.
// Wechselt das Thema, kommt die Liste sofort neu; sonst alle 30 s.
import { useQuery } from '@tanstack/react-query';
import { Newspaper } from 'lucide-react';
import { hasNews, type NewsItem } from '../../../shared/news';
import { newsApi } from '../../apiHome';
import type { Player } from './usePlayer';

/** Sender, zu dem gerade Kurzmeldungen passen (nur wenn er läuft) */
export const newsStation = (p: Player) => (p.playing && p.station && hasNews(p.station.id) ? p.station.id : null);

/** Länger kein frischer Abruf ⇒ „Nicht aktuell“ (Quellen werden alle 3 min geholt) */
const STALE_MS = 10 * 60_000;

const clock = (at: string | null) => (at ? new Date(at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : null);

function Item({ n }: { n: NewsItem }) {
  const tag = n.hit ? 'Gerade im Radio' : n.heard ? `Im Radio um ${clock(n.heard)}` : null;
  return (
    <li className={`news-item${n.hit ? ' hit' : ''}`}>
      {tag && <span className="news-tag">{tag}</span>}
      <b>{n.title}</b>
      {n.text && <p>{n.text}</p>}
      <span className="muted">{[n.source, clock(n.at)].filter(Boolean).join(' · ')}</span>
    </li>
  );
}

export function News({ p, id = 'home-news' }: { p: Player; id?: string }) {
  const sid = newsStation(p);
  const q = useQuery({
    queryKey: ['home', 'news', sid, p.line],
    queryFn: () => newsApi(sid!),
    enabled: !!sid,
    refetchInterval: 30_000,
    retry: false,
    placeholderData: (prev) => prev,
  });
  if (!sid) return null;
  const items = q.data?.items ?? [];
  const updated = q.data?.updated ?? null;
  const old = !!q.data && (!updated || Date.now() - Date.parse(updated) > STALE_MS || q.isError);
  return (
    <section className="card home-news" aria-labelledby={id}>
      <div className="card-head">
        <Newspaper size={20} aria-hidden />
        <h2 id={id} className="grow">
          Kurz gemeldet
        </h2>
        {q.data && (
          <span className={`sub${old ? ' news-old' : ''}`}>
            {old ? `Nicht aktuell${updated ? ` · Stand ${clock(updated)}` : ''}` : `Stand ${clock(updated)}`}
          </span>
        )}
      </div>
      <div className="news-body">
        {q.isPending && <p className="muted">Meldungen werden geholt …</p>}
        {(q.isError || q.data?.updated === null) && !items.length && <p className="muted">Meldungen gerade nicht erreichbar</p>}
        {items.length > 0 && (
          <ul className="news-list">
            {items.map((n) => (
              <Item key={n.source + n.title} n={n} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
