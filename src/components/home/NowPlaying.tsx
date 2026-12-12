// Musik-Karte: wo es spielt (Sonos-Räume oder dieses Gerät), was läuft, Stopp/Pause/Weiter, Lautstärke, Sender-Schnellstart.
import { useState } from 'react';
import { Pause, Play, Radio, SkipForward, Square, Volume1, Volume2 } from 'lucide-react';

// Vorschau: Logos liegen nur lokal (public/senderlogos, nicht im Repo) – fehlt eins, steht der Kurzname da
const STATIONS = [
  { id: 'info', name: 'rbb24 Inforadio', short: 'Info', show: 'Nachrichten im 20-Minuten-Takt', logo: 'rbbInforadio' },
  { id: 'eins', name: 'radioeins', short: 'eins', show: 'Musik für Erwachsene', logo: 'radioeins' },
  { id: '888', name: 'rbb 88.8', short: '88.8', show: 'Berlin', logo: 'rbb888' },
  { id: 'antenne', name: 'Antenne Brandenburg', short: 'Antenne', show: 'Brandenburg', logo: 'antennebrandenburg' },
] as const;
type Station = (typeof STATIONS)[number];

/** Senderlogo auf eigenem Grund; ohne Logo der Kurzname */
function Cover({ s, round }: { s: Station | undefined; round?: boolean }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className={`home-cover${round ? ' round' : ''} ${s ? `st-${s.id}` : 'none'}`} aria-hidden>
      {!s ? <Radio size={28} /> : broken ? s.short : <img src={`/senderlogos/${s.logo}.png`} alt="" onError={() => setBroken(true)} />}
    </span>
  );
}
const ROOMS = ['Wohnzimmer', 'Küche', 'Kinderzimmer', 'Dieses Gerät'] as const;

export function NowPlaying() {
  const [room, setRoom] = useState<(typeof ROOMS)[number]>('Wohnzimmer');
  const [station, setStation] = useState<Station['id'] | null>('eins');
  const [playing, setPlaying] = useState(true);
  const [vol, setVol] = useState(35);
  const st = STATIONS.find((s) => s.id === station);
  const next = () => setStation((id) => STATIONS[(STATIONS.findIndex((s) => s.id === id) + 1) % STATIONS.length]!.id);
  const start = (id: Station['id']) => { setStation(id); setPlaying(true); };
  const step = (d: number) => setVol((v) => Math.min(100, Math.max(0, v + d)));
  return (
    <section className="card home-music" aria-labelledby="home-music">
      <div className="card-head"><h2 id="home-music" className="grow">Musik</h2></div>
      <div className="home-rooms seg" role="radiogroup" aria-label="Wo spielen">
        {ROOMS.map((r) => (
          <button key={r} type="button" role="radio" aria-checked={room === r} className={room === r ? 'on' : ''} onClick={() => setRoom(r)}>{r}</button>
        ))}
      </div>
      <div className="home-now">
        <Cover key={st?.id ?? 'none'} s={st} />
        <div className="home-now-txt">
          <span className="home-now-src">{st ? (playing ? `Läuft · ${room}` : `Pausiert · ${room}`) : room}</span>
          <b>{st?.name ?? 'Nichts läuft'}</b>
          <span className="muted">{st?.show ?? 'Sender unten antippen'}</span>
        </div>
      </div>
      <div className="home-ctrl">
        <button type="button" className="btn ghost icon" onClick={() => { setStation(null); setPlaying(false); }} disabled={!st} aria-label="Stopp"><Square size={24} /></button>
        <button type="button" className="btn icon home-play" onClick={() => setPlaying((p) => !p)} disabled={!st} aria-label={playing ? 'Pause' : 'Weiter abspielen'}>
          {playing ? <Pause size={28} /> : <Play size={28} />}
        </button>
        <button type="button" className="btn ghost icon" onClick={next} disabled={!st} aria-label="Nächster Sender"><SkipForward size={24} /></button>
      </div>
      <div className="home-vol">
        <button type="button" className="btn ghost icon" onClick={() => step(-5)} aria-label="Leiser"><Volume1 size={24} /></button>
        <input type="range" min={0} max={100} value={vol} onChange={(e) => setVol(Number(e.target.value))} aria-label="Lautstärke" aria-valuetext={`${vol} Prozent`} style={{ '--fill': `${vol}%` } as React.CSSProperties} />
        <button type="button" className="btn ghost icon" onClick={() => step(5)} aria-label="Lauter"><Volume2 size={24} /></button>
        <span className="home-vol-n" aria-hidden>{vol}</span>
      </div>
      <div className="home-stations">
        {STATIONS.map((s) => (
          <button key={s.id} type="button" className={`home-station${station === s.id ? ' on' : ''}`} onClick={() => start(s.id)} aria-pressed={station === s.id}>
            <Cover s={s} round />
            <span className="home-station-txt"><b>{s.name}</b><span>{station === s.id && playing ? 'läuft' : 'Starten'}</span></span>
          </button>
        ))}
      </div>
    </section>
  );
}
