// iPhone: schmale Player-Leiste unten (Cover, Titel, AirPlay in Safari, Play/Pause). Antippen klappt die ganze Bühne als Fenster auf.
import { useEffect, useState } from 'react';
import { Airplay, Music, Pause, Play } from 'lucide-react';
import { plexCoverUrl } from '../../apiPlex';
import { radio } from '../../lib/radio';
import { Modal } from '../ui';
import { Stage } from './Stage';
import { Cover } from './stations';
import { usePlayer } from './usePlayer';
import { useMediaSession } from './mediaSession';

export function MiniPlayer() {
  const p = usePlayer();
  useMediaSession(p); // „Läuft gerade“ beim Radio auch am iPhone auf dem Sperrbildschirm
  const [open, setOpen] = useState(false);
  useEffect(() => {
    radio.watchTargets();
  }, []); // Safari meldet AirPlay-Boxen erst, wenn es einen Player gibt
  const cover = p.track?.cover;
  return (
    <>
      <div className="mini-player" role="group" aria-label="Player">
        <button
          type="button"
          className="mini-open"
          onClick={() => setOpen(true)}
          aria-label={`Player öffnen${p.title ? `: ${p.title}` : ''}`}
        >
          {p.station ? (
            <Cover key={p.station.id} s={p.station} />
          ) : (
            <span className="home-cover" aria-hidden>
              {cover ? <img src={plexCoverUrl(cover)} alt="" /> : <Music size={20} />}
            </span>
          )}
          <span className="mini-txt">
            <b>{p.title ?? 'Nichts läuft'}</b>
            {(p.connecting ?? p.line) && <span className="muted">{p.connecting ?? p.line}</span>}
          </span>
        </button>
        {p.airplay && (
          <button
            type="button"
            className={`btn ghost icon${p.airplay.wireless ? ' home-airplay-on' : ''}`}
            onClick={p.airplay.pick}
            aria-label={p.airplay.wireless ? 'AirPlay: Box wechseln' : 'Über AirPlay abspielen'}
          >
            <Airplay size={20} />
          </button>
        )}
        <button
          type="button"
          className="btn icon home-play"
          onClick={p.playing ? p.pause : p.play}
          disabled={!p.title}
          aria-label={p.playing ? 'Pause' : 'Abspielen'}
        >
          {p.playing ? <Pause size={20} /> : <Play size={20} />}
        </button>
      </div>
      {open && (
        <Modal title="Player" onClose={() => setOpen(false)}>
          <Stage id="home-music-sheet" />
        </Modal>
      )}
    </>
  );
}
