// Karte „Plexamp“: was auf dem eigenen Plex-Server gerade läuft (Cover, Titel, Gerät) und ein Knopf, der die Plexamp-App öffnet.
// Gespielt und per AirPlay verteilt wird in Plexamp selbst; ohne Verbindung (Einstellungen → Funktionen) fehlt die Karte.
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Music, Pause } from 'lucide-react';
import type { PlexNow } from '../../../shared/plex';
import { plexApi, plexCoverUrl } from '../../apiPlex';
import { useApp } from '../../ctx';

/** plexamp:// öffnet die App (iPhone, iPad, Mac) – ein bestimmtes Album lässt sich so nicht anspringen. Nicht am Wand-iPad:
 *  dort ist Plexamp meist nicht installiert, der Knopf liefe ins Leere. */
const APPLE = typeof navigator !== 'undefined' && /iPhone|iPad|Macintosh/.test(navigator.userAgent);

function PlexCover({ k }: { k: string | null }) {
  const [broken, setBroken] = useState(false);
  if (!k || broken) return <span className="home-cover plex-cover" aria-hidden="true"><Music size={28} /></span>;
  return <span className="home-cover plex-cover"><img src={plexCoverUrl(k)} alt="" width={72} height={72} onError={() => setBroken(true)} /></span>;
}

function Track({ t }: { t: PlexNow }) {
  const sub = [t.artist, t.album].filter(Boolean).join(' – ');
  return (
    <li className="plex-track">
      <PlexCover key={t.cover ?? t.key} k={t.cover} />
      <div className="home-now-txt">
        <b>{t.title}</b>
        {sub && <span className="plex-sub">{sub}</span>}
        <span className="muted plex-player">{!t.playing && <><Pause size={14} aria-hidden="true" /> Pausiert · </>}{t.player}</span>
      </div>
    </li>
  );
}

export function PlexCard() {
  const { me } = useApp();
  const q = useQuery({ queryKey: ['home', 'plex'], queryFn: plexApi.home, refetchInterval: 10_000, retry: false });
  const d = q.data;
  if (!d?.configured) return null;
  return (
    <section className="card home-music plex" aria-labelledby="home-plex">
      <div className="card-head">
        <h2 id="home-plex" className="grow">Plexamp</h2>
        {APPLE && me.role !== 'display' && <a className="btn ghost sm" href="plexamp://"><ExternalLink size={16} /> Plexamp öffnen</a>}
      </div>
      {d.now.length
        ? <ul className="plex-list">{d.now.map((t) => <Track key={t.key} t={t} />)}</ul>
        : <p className="muted plex-empty">{d.error ?? 'Gerade läuft nichts in Plexamp.'}</p>}
    </section>
  );
}
