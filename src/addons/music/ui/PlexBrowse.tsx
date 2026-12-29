// Plex im Regal: Kacheln (Alben, Interpreten), geöffnete Kachel (Titel bzw. Alben des Interpreten) und Suche.
// Ein Tipp auf einen Titel spielt ab dort; „Alle abspielen“ von vorn, „Zufällig“ gemischt.
import { useState, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, Disc3, Play, Shuffle, UserRound, Volume2 } from 'lucide-react';
import { formatDuration, type PlexItem, type PlexKind, type PlexSort, type PlexTrack } from '../../../../shared/addons/music/plex';
import { plexApi, plexCoverUrl } from '../apiPlex';
import { errMsg } from '../../../lib/mutationErrors';
import { radio, shuffled } from '../lib/radio';
import type { Open } from '../lib/jump';
import { SlideMark } from '../../../components/SlideMark';

const ICON = { album: Disc3, artist: UserRound };
/** Reihenfolge der Alben bleibt beim Wechsel der Reiter (bis zum Neuladen) */
let albumSort: PlexSort = 'new';
/** Abfrage einer Reiter-Liste – dieselbe fürs Regal und fürs Vorladen (Shelf.tsx) */
export const plexList = (kind: PlexKind, sort: PlexSort = kind === 'album' ? albumSort : 'title') => ({
  queryKey: ['home', 'plex', 'browse', kind, sort],
  queryFn: () => plexApi.browse(kind, sort),
  staleTime: 5 * 60_000,
});

function Art({ item, size }: { item: Pick<PlexItem, 'kind' | 'cover'>; size?: 'lg' }) {
  const [broken, setBroken] = useState(false);
  const Icon = ICON[item.kind];
  return (
    <span className={`plex-art ${item.kind}${size ? ` ${size}` : ''}`} aria-hidden>
      {item.cover && !broken ? (
        <img src={plexCoverUrl(item.cover)} alt="" loading="lazy" onError={() => setBroken(true)} />
      ) : (
        <Icon size={size ? 56 : 28} />
      )}
    </span>
  );
}

function Grid({ items, onOpen }: { items: PlexItem[]; onOpen: (o: Open) => void }) {
  if (!items.length) return <p className="muted shelf-empty">Nichts gefunden.</p>;
  return (
    <ul className="plex-grid">
      {items.map((i) => (
        <li key={`${i.kind}-${i.id}`}>
          <button type="button" className="plex-tile" onClick={() => onOpen({ kind: i.kind, id: i.id })}>
            <Art item={i} />
            <b>{i.title}</b>
            {i.sub && <span className="muted">{i.sub}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function Tracks({ tracks, numbered }: { tracks: PlexTrack[]; numbered?: boolean }) {
  const s = useSyncExternalStore(radio.subscribe, radio.get);
  const now = s.source === 'plex' ? s.queue[s.index]?.id : undefined;
  return (
    <ol className="plex-tracks">
      {tracks.map((t, i) => (
        <li key={`${t.id}-${i}`}>
          <button
            type="button"
            className={`plex-track${now === t.id ? ' on' : ''}`}
            disabled={!t.playable}
            onClick={() => radio.playTracks(tracks, i)}
            aria-current={now === t.id ? 'true' : undefined}
          >
            <span className="plex-no muted">
              {now === t.id ? <Volume2 size={16} aria-label="Läuft" /> : numbered ? i + 1 : <Play size={14} aria-hidden />}
            </span>
            <span className="plex-t">
              <b>{t.title}</b>
              {t.artist && <span className="muted">{t.artist}</span>}
            </span>
            <span className="muted plex-dur">{t.playable ? formatDuration(t.duration) : 'Format geht nicht'}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

function Detail({ open, onOpen, onBack, back }: { open: Open; onOpen: (o: Open) => void; onBack: () => void; back: string }) {
  const q = useQuery({
    queryKey: ['home', 'plex', 'open', open.kind, open.id],
    queryFn: () => plexApi.open(open.kind, open.id),
    staleTime: 5 * 60_000,
  });
  const d = q.data;
  const shuffle = () => {
    if (d) radio.playTracks(shuffled(d.tracks));
  };
  return (
    <div className="plex-detail">
      <button type="button" className="btn ghost sm plex-back" onClick={onBack}>
        <ChevronLeft size={20} /> {back}
      </button>
      {q.isError && (
        <div className="note err" role="alert">
          {errMsg(q.error)}
        </div>
      )}
      {d && (
        <>
          <div className="plex-head">
            <Art item={d.item} size="lg" />
            <div className="plex-head-txt">
              <b>{d.item.title}</b>
              {d.item.sub && <span className="muted">{d.item.sub}</span>}
              {d.tracks.length > 0 && (
                <div className="row">
                  <button type="button" className="btn sm" onClick={() => radio.playTracks(d.tracks)}>
                    <Play size={16} /> Alle abspielen
                  </button>
                  <button type="button" className="btn ghost sm" onClick={shuffle}>
                    <Shuffle size={16} /> Zufällig
                  </button>
                </div>
              )}
            </div>
          </div>
          {d.item.kind === 'artist' ? (
            <Grid items={d.albums} onOpen={onOpen} />
          ) : (
            <Tracks tracks={d.tracks} numbered={d.item.kind === 'album'} />
          )}
        </>
      )}
      {q.isPending && <p className="muted shelf-empty">Lädt …</p>}
    </div>
  );
}

/** Ein Plex-Reiter: Kacheln, darin blättern (Interpret ⇒ Album ⇒ Titel) und zurück. `start`: gleich geöffnet (Sprung vom Player) */
export function PlexShelf({ kind, start }: { kind: PlexKind; start?: Open }) {
  const [path, setPath] = useState<Open[]>(start ? [start] : []);
  const [sort, setSort] = useState<PlexSort>(kind === 'album' ? albumSort : 'title');
  const q = useQuery(plexList(kind, sort));
  const top = path[path.length - 1];
  if (top)
    return (
      <Detail
        key={`${top.kind}-${top.id}`}
        open={top}
        onOpen={(o) => setPath([...path, o])}
        onBack={() => setPath(path.slice(0, -1))}
        back={path.length > 1 ? 'Interpret' : { album: 'Alben', artist: 'Interpreten' }[kind]}
      />
    );
  if (q.isError)
    return (
      <div className="note err" role="alert">
        {errMsg(q.error)}
      </div>
    );
  const pick = (s: PlexSort) => {
    albumSort = s;
    setSort(s);
  };
  return (
    <>
      {kind === 'album' && (
        <SlideMark className="seg plex-sort" role="group" aria-label="Reihenfolge">
          <button type="button" className={sort === 'new' ? 'on' : ''} aria-pressed={sort === 'new'} onClick={() => pick('new')}>
            Neueste
          </button>
          <button type="button" className={sort === 'title' ? 'on' : ''} aria-pressed={sort === 'title'} onClick={() => pick('title')}>
            A–Z
          </button>
        </SlideMark>
      )}
      {q.data ? <Grid items={q.data.items} onOpen={(o) => setPath([o])} /> : <p className="muted shelf-empty">Lädt …</p>}
    </>
  );
}

export function PlexSearch({ q }: { q: string }) {
  const [open, setOpen] = useState<Open[]>([]);
  const r = useQuery({ queryKey: ['home', 'plex', 'search', q], queryFn: () => plexApi.search(q), staleTime: 60_000 });
  const top = open[open.length - 1];
  if (top)
    return (
      <Detail
        key={`${top.kind}-${top.id}`}
        open={top}
        onOpen={(o) => setOpen([...open, o])}
        onBack={() => setOpen(open.slice(0, -1))}
        back="Suche"
      />
    );
  if (r.isError)
    return (
      <div className="note err" role="alert">
        {errMsg(r.error)}
      </div>
    );
  if (!r.data) return <p className="muted shelf-empty">Sucht …</p>;
  return (
    <>
      {r.data.tracks.length > 0 && (
        <>
          <h3 className="shelf-h">Titel</h3>
          <Tracks tracks={r.data.tracks} />
        </>
      )}
      {(r.data.items.length > 0 || !r.data.tracks.length) && (
        <>
          <h3 className="shelf-h">Alben und Interpreten</h3>
          <Grid items={r.data.items} onOpen={(o) => setOpen([o])} />
        </>
      )}
    </>
  );
}
