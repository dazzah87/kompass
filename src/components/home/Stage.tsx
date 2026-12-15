// „Bühne“ des Players: großes Cover (Senderlogo bzw. Album), Quelle, Titel, Bedienung, Lautstärke, AirPlay.
// Der Hintergrund nimmt leicht die Farbe des Covers bzw. Senderlogos an (oben kräftiger, nach unten auslaufend). Am iPhone steht sie im aufgeklappten Fenster (MiniPlayer.tsx).
import { useEffect, useState } from 'react';
import { Airplay, Music, Pause, Play, SkipBack, SkipForward, Square } from 'lucide-react';
import { plexCoverUrl } from '../../apiPlex';
import { radio } from '../../lib/radio';
import { imageTint } from '../../lib/logoFill';
import { Cover } from './stations';
import { usePlayer, type Player } from './usePlayer';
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

export function Stage({ id = 'home-music' }: { id?: string }) {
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
        ? 'Unter Radio oder Plex etwas antippen'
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
          {p.line && !p.error && !p.connecting ? <span className="home-onair">{p.line}</span> : <span className="muted">{status}</span>}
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
        <button
          type="button"
          className="btn icon home-play"
          onClick={p.playing ? p.pause : p.play}
          disabled={!loaded}
          aria-label={p.playing ? 'Pause' : 'Abspielen'}
        >
          {p.playing ? <Pause size={28} /> : <Play size={28} />}
        </button>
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
