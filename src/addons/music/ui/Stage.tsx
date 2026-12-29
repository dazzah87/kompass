// „Bühne“ des Players: großes Cover (Senderlogo bzw. Album), Quelle, Titel, Bedienung, Lautstärke, AirPlay.
// Der Hintergrund nimmt leicht die Farbe des Covers bzw. Senderlogos an (oben kräftiger, nach unten auslaufend). Am iPhone steht sie im aufgeklappten Fenster (MiniPlayer.tsx).
import { useEffect, useState } from 'react';
import { Airplay, Music, SkipBack, SkipForward, Square } from 'lucide-react';
import { plexCoverUrl } from '../apiPlex';
import { radio } from '../lib/radio';
import { imageTint } from '../lib/logoFill';
import { PlayButton } from './PlayButton';
import { Cover } from './stations';
import { usePlayer, type Player } from './usePlayer';
import { TrackLinks } from './TrackLinks';
import { VolumeRow } from './VolumeRow';
import { useMediaSession } from './mediaSession';

function Art({ p, onTint }: { p: Player; onTint: (c: string | null) => void }) {
  const [broken, setBroken] = useState(false);
  const key = p.track?.cover ?? null;
  useEffect(() => {
    setBroken(false);
    onTint(null);
  }, [key, p.station?.id, onTint]);
  if (p.station)
    return (
      <span className="stage-art">
        <Cover key={p.station.id} s={p.station} onTint={onTint} />
      </span>
    );
  if (!key || broken)
    return (
      <span className="stage-art">
        <span className="home-cover" aria-hidden>
          <Music size={56} />
        </span>
      </span>
    );
  return (
    <span className="stage-art">
      <span className="home-cover">
        <img src={plexCoverUrl(key)} alt="" onLoad={(e) => onTint(imageTint(e.currentTarget))} onError={() => setBroken(true)} />
      </span>
    </span>
  );
}

/** onJump: nach dem Sprung zu Album oder Interpret (schließt am iPhone das Fenster) */
export function Stage({ id = 'home-music', onJump }: { id?: string; onJump?: () => void }) {
  const p = usePlayer();
  const [tint, setTint] = useState<string | null>(null);
  useEffect(() => {
    radio.watchTargets();
  }, []); // Safari meldet AirPlay-Boxen erst, wenn es einen Player gibt
  useMediaSession(p);
  const loaded = p.title !== null;
  const status = p.error
    ? 'Gerade nicht erreichbar'
    : p.connecting
      ? p.connecting
      : !loaded
        ? 'Tippe an, was du hören möchtest'
        : p.playing
          ? 'Läuft'
          : 'Pausiert';
  return (
    <section className="card home-music stage" aria-labelledby={id}>
      <span className="stage-tint" style={{ backgroundColor: tint ?? 'transparent' }} aria-hidden />
      <div className="card-head">
        <h2 id={id} className="grow">
          Läuft gerade
        </h2>
        {p.source && <span className={`stage-src ${p.source}`}>{p.source === 'radio' ? 'Radio' : 'Plex'}</span>}
        {p.airplay && (
          <button
            type="button"
            className={`btn ghost sm${p.airplay.wireless ? ' home-airplay-on' : ''}`}
            onClick={p.airplay.pick}
            aria-label={p.airplay.wireless ? 'AirPlay: Box wechseln' : 'Über AirPlay abspielen'}
          >
            <Airplay size={16} /> AirPlay
          </button>
        )}
      </div>
      <Art p={p} onTint={setTint} />
      <div className="home-now">
        <div className="home-now-txt">
          <b>{p.title ?? 'Nichts läuft'}</b>
          {p.error || p.connecting || !p.line ? (
            <span className="muted">{status}</span>
          ) : p.track?.artistId || p.track?.albumId ? (
            <TrackLinks track={p.track} onJump={onJump} />
          ) : (
            <span className="home-onair">{p.line}</span>
          )}
        </div>
      </div>
      <div className="home-ctrl">
        <button
          type="button"
          className="btn ghost icon"
          onClick={p.prev}
          disabled={!p.canPrev}
          aria-label={p.source === 'plex' ? 'Voriger Titel' : 'Voriger Sender'}
        >
          <SkipBack size={20} />
        </button>
        <PlayButton p={p} size={28} />
        <button
          type="button"
          className="btn ghost icon"
          onClick={p.next}
          disabled={!p.canNext}
          aria-label={p.source === 'plex' ? 'Nächster Titel' : 'Nächster Sender'}
        >
          <SkipForward size={20} />
        </button>
        <button type="button" className="btn ghost icon home-stop" onClick={p.stop} disabled={!loaded} aria-label="Stopp">
          <Square size={16} />
        </button>
      </div>
      <VolumeRow p={p} />
    </section>
  );
}
