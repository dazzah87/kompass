// „Kurz gemeldet“: Läuft der Nachrichtensender, stehen neben bzw. unter dem Player Meldungen zum Thema, das er gerade sendet
// (Überschrift und Kurztext der Redaktion, holt der Kompass-Rechner – server/home/news.ts). Keine Links nach außen.
// Wechselt das Thema, kommt die Liste sofort neu; sonst jede Minute.
import { useQuery } from '@tanstack/react-query';
import { Newspaper } from 'lucide-react';
import { hasNews, type NewsItem } from '../../../shared/news';
import { newsApi } from '../../apiHome';
import type { Player } from './usePlayer';

/** Sender, zu dem gerade Kurzmeldungen passen (nur wenn er läuft) */
export const newsStation = (p: Player) => (p.playing && p.station && hasNews(p.station.id) ? p.station.id : null);

const clock = (at: string | null) => (at ? new Date(at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : null);

function Item({ n }: { n: NewsItem }) {
  return (
    <li className="news-item">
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
    refetchInterval: 60_000,
    retry: false,
    placeholderData: (prev) => prev,
  });
  if (!sid) return null;
  const items = q.data?.items ?? [];
  const hits = items.filter((n) => n.hit);
  const rest = items.filter((n) => !n.hit);
  return (
    <section className="card home-news" aria-labelledby={id}>
      <div className="card-head">
        <Newspaper size={20} aria-hidden />
        <h2 id={id} className="grow">
          Kurz gemeldet
        </h2>
      </div>
      <div className="news-body" aria-live="polite">
        {q.isPending && <p className="muted">Meldungen werden geholt …</p>}
        {q.isError && !q.data && <p className="muted">Meldungen gerade nicht erreichbar</p>}
        {hits.length > 0 && (
          <>
            <h3 className="news-h">Zum Thema im Radio</h3>
            <ul className="news-list">
              {hits.map((n) => (
                <Item key={n.source + n.title} n={n} />
              ))}
            </ul>
          </>
        )}
        {rest.length > 0 && (
          <>
            <h3 className="news-h">{hits.length ? 'Weitere Meldungen' : 'Neueste Meldungen'}</h3>
            <ul className="news-list">
              {rest.map((n) => (
                <Item key={n.source + n.title} n={n} />
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
