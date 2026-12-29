// Play/Pause mit Ring drumherum. Plex-Titel: Der Ring füllt sich bis zum Ende. Radio hat kein Ende: Der Ring ist geschlossen,
// solange der Sender läuft. Bis Ton kommt („Verbinde …“), kreist ein kurzes Stück.
import { useSyncExternalStore } from 'react';
import { Pause, Play } from 'lucide-react';
import type { Station } from '../../../../shared/addons/music/home';
import { formatDuration } from '../../../../shared/addons/music/plex';
import { trackProgress } from '../lib/playhead';
import { playhead } from '../lib/radio';
import type { Player } from './usePlayer';

function Ring({ p }: { p: Player }) {
  const head = useSyncExternalStore(playhead.subscribe, playhead.get);
  const done = p.track && trackProgress(head, p.track.duration);
  const busy = !!p.connecting;
  const part = busy ? 0.25 : p.track ? (done?.part ?? 0) : p.playing ? 1 : 0;
  const progress = done && {
    role: 'progressbar',
    'aria-label': 'Fortschritt im Titel',
    'aria-valuenow': Math.round(done.part * 100),
    'aria-valuetext': `${formatDuration(done.atMs) || '0:00'} von ${formatDuration(done.ofMs)}`,
  };
  return (
    <span className={`home-ring${busy ? ' busy' : ''}`} {...(progress || { 'aria-hidden': true })}>
      <svg aria-hidden>
        <circle className="home-ring-track" cx="50%" cy="50%" />
        {/* pathLength 100: Strichlänge = Prozent; ganz leer weglassen, sonst bliebe das runde Strichende als Punkt stehen */}
        {part > 0 && <circle className="home-ring-part" cx="50%" cy="50%" pathLength={100} strokeDasharray={`${part * 100} 100`} />}
      </svg>
    </span>
  );
}

/** `last`: solange nichts geladen ist, startet Play diesen Sender */
export function PlayButton({ p, size, last }: { p: Player; size: number; last?: Station }) {
  const loaded = p.title !== null;
  return (
    <span className="home-play-wrap">
      {loaded && <Ring p={p} />}
      <button
        type="button"
        className={`btn icon home-play${p.playing ? ' playing' : ''}`}
        onClick={p.playing ? p.pause : p.play}
        disabled={!loaded && !last}
        aria-label={p.playing ? 'Pause' : last ? `${last.name} abspielen` : 'Abspielen'}
      >
        <Play size={size} />
        <Pause size={size} />
      </button>
    </span>
  );
}
