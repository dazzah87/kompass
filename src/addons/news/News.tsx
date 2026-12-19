// „Kurz gemeldet“: Läuft der Nachrichtensender, stehen neben bzw. unter dem Player Meldungen zum Thema, das er gerade sendet
// (Überschrift als Kopf, darunter Kurztext der Redaktion, holt der Kompass-Rechner – server/addons/news/news.ts). Keine Links nach außen.
// Protokoll dessen, was der Sender gerade bespricht: je Thema ein Eintrag (neuestes oben, höchstens 20) mit den Meldungen
// dazu (eine je Thema); das oberste trägt rechts ein rotes „Live“, solange es läuft. Musik und Werbung zählen nicht (Server).
// Fast live: beim Mithören alle 5 s, sonst alle 15 s. „Erkennt Themen“ = Themen aus dem Gehörten (Server).
import { useQuery } from '@tanstack/react-query';
import { Newspaper } from 'lucide-react';
import { hasNews, type NewsEntry, type NewsFeed, type TopicEntry } from '../../../shared/addons/news/news';
import { newsApi } from '../music/apiHome';
import type { Player } from '../music/ui/usePlayer';

/** Sender, zu dem gerade Kurzmeldungen passen (nur wenn er läuft) */
export const newsStation = (p: Player) => (p.playing && p.station && hasNews(p.station.id) ? p.station.id : null);

/** Länger kein frischer Abruf ⇒ „Nicht aktuell“ (Quellen werden alle 3 min geholt) */
const STALE_MS = 10 * 60_000;

/** Zustand des Mithörens im Kopf der Karte (server/addons/news/listen.ts) */
const EAR: Record<NewsFeed['ear'], string> = {
  live: 'Erkennt Themen',
  start: 'Erkennung startet …',
  pause: 'Erkennung gestört',
  off: 'Erkennung aus',
};

const clock = (at: string | null) => (at ? new Date(at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : null);

/** Meldung zum Thema: ihre Überschrift steht schon im Kopf des Eintrags, hier nur Kurztext und Quelle */
function Item({ n }: { n: NewsEntry }) {
  return (
    <div className="news-item">
      {n.text && <p>{n.text}</p>}
      {/* nur die Quelle: die Uhrzeit steht einmal rechts im Kopf (seit wann die Meldung da ist) – zwei Zeiten verwirrten */}
      <span className="muted">{n.source}</span>
    </div>
  );
}

/** Ein Thema: Überschrift der Meldung, daneben „Live“ bzw. die Uhrzeit. Ohne Meldung (nur beim laufenden Thema) keine
 *  Stichworte – die Spracherkennung versteht Wörter oft falsch –, sondern nur ein Hinweis, dass Kompass noch sucht. */
function Topic({ t, now }: { t: TopicEntry; now: boolean }) {
  const n = t.items[0];
  return (
    <li className={`news-topic-entry${now ? ' now' : ''}`}>
      <div className={`news-topic-head${n ? '' : ' wait'}`}>
        {n ? <b className="news-topic">{n.title}</b> : <span className="news-topic news-wait muted">Kompass sucht die Meldung dazu …</span>}
        {now ? (
          <span className="news-tag news-live" title="Gerade im Radio">
            <span className="news-live-dot" aria-hidden />
            Live
          </span>
        ) : (
          <span className="news-tag">{clock(t.found ?? t.at)}</span>
        )}
      </div>
      {n && <Item n={n} />}
    </li>
  );
}

export function News({ p, id = 'home-news' }: { p: Player; id?: string }) {
  const sid = newsStation(p);
  const q = useQuery({
    queryKey: ['home', 'news', sid, p.line],
    queryFn: () => newsApi(sid!),
    enabled: !!sid,
    // hört Kompass mit, kommt alle 10 s ein neues Stück – dann öfter nachsehen
    refetchInterval: (query) => (query.state.data?.ear === 'live' ? 5_000 : 15_000),
    retry: false,
    placeholderData: (prev) => prev,
  });
  if (!sid) return null;
  const live = !!q.data?.current;
  // Themen ohne Meldung zeigt die Karte nicht – außer dem laufenden (dort „sucht …“)
  // Zeit = seit wann die Meldung da ist ⇒ danach sortiert, das laufende Thema bleibt oben
  const all = q.data?.entries ?? [];
  const when = (t: TopicEntry) => (live && t === all[0] ? Infinity : Date.parse(t.found ?? t.at) || 0);
  const entries = all.filter((t, i) => t.items.length || (i === 0 && live)).sort((a, b) => when(b) - when(a));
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
            {old ? `Nicht aktuell${updated ? ` · Stand ${clock(updated)}` : ''}` : `${EAR[q.data.ear]} · Stand ${clock(updated)}`}
          </span>
        )}
      </div>
      <div className="news-body">
        {q.isPending && <p className="muted">Themen werden geholt …</p>}
        {q.isError && !q.data && <p className="muted">Gerade nicht erreichbar</p>}
        {q.data && !entries.length && <p className="muted">Sobald der Sender ein Thema nennt, steht es hier – mit den Meldungen dazu.</p>}
        {entries.length > 0 && (
          <ol className="news-topics">
            {entries.map((t, i) => (
              <Topic key={t.at + t.topic} t={t} now={i === 0 && live && t === q.data?.entries[0]} />
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
