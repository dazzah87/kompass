// Musik-Karte: oben rechts der Lautsprecher (Menü), darunter was läuft mit Stopp/Pause/Weiter, Lautstärke, Sender-Schnellstart.
import { useState } from 'react';
import { ChevronDown, Pause, Play, SkipForward, Speaker, Square, Volume1, Volume2 } from 'lucide-react';
import { usePopoverAnchor } from '../../hooks';
import { Popover } from '../overlays';
import { Cover, STATIONS, StationPicks, type Station } from './stations';

const ROOMS = ['Wohnzimmer', 'Küche', 'Kinderzimmer', 'Dieses Gerät'] as const;

export function NowPlaying() {
  const [room, setRoom] = useState<(typeof ROOMS)[number]>('Wohnzimmer');
  const [station, setStation] = useState<Station['id'] | null>('eins');
  const [playing, setPlaying] = useState(true);
  const [vol, setVol] = useState(35);
  const menu = usePopoverAnchor();
  const st = STATIONS.find((s) => s.id === station);
  const next = () => setStation((id) => STATIONS[(STATIONS.findIndex((s) => s.id === id) + 1) % STATIONS.length]!.id);
  const step = (d: number) => setVol((v) => Math.min(100, Math.max(0, v + d)));
  return (
    <section className="card home-music" aria-labelledby="home-music">
      <div className="card-head">
        <h2 id="home-music" className="grow">Musik</h2>
        <button type="button" className="btn ghost sm" onPointerDown={menu.onPointerDown} onClick={menu.toggle} aria-expanded={!!menu.anchor} aria-label={`Lautsprecher: ${room}`}>
          <Speaker size={16} /> {room} <ChevronDown size={16} />
        </button>
      </div>
      {menu.anchor && (
        <Popover anchor={menu.anchor} onClose={menu.close}>
          <div role="group" aria-label="Wo spielen">
            {ROOMS.map((r) => <button key={r} type="button" aria-pressed={room === r} className={`menu-item${room === r ? ' on' : ''}`} onClick={() => { setRoom(r); menu.close(); }}>{r}</button>)}
          </div>
        </Popover>
      )}
      <div className="home-now">
        <Cover key={st?.id ?? 'none'} s={st} />
        <div className="home-now-txt">
          <b>{st?.name ?? 'Nichts läuft'}</b>
          <span className="muted">{st ? (playing ? st.show : 'Pausiert') : 'Sender unten antippen'}</span>
        </div>
        <div className="home-ctrl">
          <button type="button" className="btn ghost icon" onClick={() => { setStation(null); setPlaying(false); }} disabled={!st} aria-label="Stopp"><Square size={20} /></button>
          <button type="button" className="btn icon home-play" onClick={() => setPlaying((p) => !p)} disabled={!st} aria-label={playing ? 'Pause' : 'Weiter abspielen'}>
            {playing ? <Pause size={24} /> : <Play size={24} />}
          </button>
          <button type="button" className="btn ghost icon" onClick={next} disabled={!st} aria-label="Nächster Sender"><SkipForward size={20} /></button>
        </div>
      </div>
      <div className="home-vol">
        <button type="button" className="home-vol-btn" onClick={() => step(-5)} aria-label="Leiser"><Volume1 size={20} /></button>
        <input type="range" min={0} max={100} value={vol} onChange={(e) => setVol(Number(e.target.value))} aria-label="Lautstärke" aria-valuetext={`${vol} Prozent`} style={{ '--fill': `${vol}%` } as React.CSSProperties} />
        <button type="button" className="home-vol-btn" onClick={() => step(5)} aria-label="Lauter"><Volume2 size={20} /></button>
      </div>
      <StationPicks on={station} onPick={(id) => { setStation(id); setPlaying(true); }} />
    </section>
  );
}
