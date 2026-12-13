// Musik-Karte: oben rechts der Lautsprecher (Menü), darunter was läuft mit Stopp/Pause/Weiter, Lautstärke, Sender-Schnellstart.
import { useEffect, useRef, useState } from 'react';
import { Airplay, ChevronDown, Pause, Play, SkipForward, Speaker, Square, Volume1, Volume2 } from 'lucide-react';
import { usePopoverAnchor } from '../../hooks';
import { radio } from '../../lib/radio';
import { Popover } from '../overlays';
import { Cover, StationPicks } from './stations';
import { usePlayer, type Player } from './usePlayer';

/** Regler: folgt dem Finger sofort, schickt den Wert erst nach kurzer Ruhe (Sonos nicht mit jedem Schritt fluten) */
function VolumeRow({ p }: { p: Player }) {
  const [draft, setDraft] = useState<number | null>(null);
  const timer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  if (p.volume === null) return <p className="home-vol-hint muted">Lautstärke mit den Tasten am Gerät</p>;
  const v = draft ?? p.volume;
  const set = (n: number) => {
    const val = Math.max(0, Math.min(100, n));
    setDraft(val);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { p.setVolume(val); setDraft(null); }, 350);
  };
  return (
    <div className="home-vol">
      <button type="button" className="home-vol-btn" onClick={() => set(v - 5)} aria-label="Leiser"><Volume1 size={20} /></button>
      <input type="range" min={0} max={100} value={v} onChange={(e) => set(Number(e.target.value))} aria-label="Lautstärke" aria-valuetext={`${v} Prozent`} style={{ '--fill': `${v}%` } as React.CSSProperties} />
      <button type="button" className="home-vol-btn" onClick={() => set(v + 5)} aria-label="Lauter"><Volume2 size={20} /></button>
    </div>
  );
}

export function NowPlaying({ sonosOn }: { sonosOn: boolean }) {
  const p = usePlayer(sonosOn);
  const menu = usePopoverAnchor();
  const roomName = p.rooms.find((r) => r.id === p.room)?.name ?? '';
  const loaded = p.title !== null;
  useEffect(() => { radio.watchTargets(); }, []); // Safari meldet AirPlay-Boxen erst, wenn es einen Player gibt
  return (
    <section className="card home-music" aria-labelledby="home-music">
      <div className="card-head">
        <h2 id="home-music" className="grow">Musik</h2>
        {p.rooms.length > 1 && (
          <button type="button" className="btn ghost sm" onPointerDown={menu.onPointerDown} onClick={menu.toggle} aria-expanded={!!menu.anchor} aria-label={`Lautsprecher: ${roomName}`}>
            <Speaker size={16} /> <span className="home-room">{roomName}</span> <ChevronDown size={16} />
          </button>
        )}
        {p.airplay && (
          <button type="button" className={`btn ghost sm${p.airplay.wireless ? ' home-airplay-on' : ''}`} onClick={p.airplay.pick} aria-label={p.airplay.wireless ? 'AirPlay: Box wechseln' : 'Über AirPlay abspielen'}>
            <Airplay size={16} /> AirPlay
          </button>
        )}
      </div>
      {menu.anchor && (
        <Popover anchor={menu.anchor} onClose={menu.close}>
          <div role="group" aria-label="Wo spielen">
            {p.rooms.map((r) => <button key={r.id} type="button" aria-pressed={p.room === r.id} className={`menu-item${p.room === r.id ? ' on' : ''}`} onClick={() => { p.setRoom(r.id); menu.close(); }}>{r.name}</button>)}
          </div>
        </Popover>
      )}
      <div className="home-now">
        <Cover key={p.station?.id ?? p.title ?? 'none'} s={p.station} label={p.station ? null : p.title} />
        <div className="home-now-txt">
          <b>{p.title ?? (p.unknown ? 'Unbekannt' : 'Nichts läuft')}</b>
          <span className="muted">{p.error ?? (loaded ? (p.playing ? p.subtitle ?? 'Läuft' : 'Pausiert') : 'Sender unten antippen')}</span>
        </div>
        <div className="home-ctrl">
          <button type="button" className="btn ghost icon" onClick={p.stop} disabled={!loaded} aria-label="Stopp"><Square size={20} /></button>
          <button type="button" className="btn icon home-play" onClick={p.playing ? p.pause : p.play} disabled={!loaded} aria-label={p.playing ? 'Pause' : 'Abspielen'}>
            {p.playing ? <Pause size={24} /> : <Play size={24} />}
          </button>
          <button type="button" className="btn ghost icon" onClick={p.next} disabled={!p.canNext} aria-label={p.station ? 'Nächster Sender' : 'Nächster Titel'}><SkipForward size={20} /></button>
        </div>
      </div>
      <VolumeRow p={p} />
      <StationPicks on={p.playing ? p.station?.id ?? null : null} onPick={p.start} />
    </section>
  );
}
