// Startkarte links oben: Gruß, große Uhr und Sonnenbogen vor dem Himmel (Tag, Dämmerung, Nacht, Regen).
// Das Wetter steht darunter in einer eigenen Karte (BoardWeather.tsx), sein Abruf hier, weil der Himmel ihn auch braucht.
import { CloudOff } from 'lucide-react';
import { useApp } from '../../ctx';
import { useNow, useWeather } from '../../hooks';
import { greeting } from '../../lib/board';
import { fmt } from '../../lib/date';
import { isWet, skyAt, skyTone } from '../../lib/sky';
import { BoardWeather } from './BoardWeather';
import { SkyArc } from './SkyArc';

function Time({ secs }: { secs: boolean }) {
  const now = useNow(secs ? 1000 : 60_000);
  return (
    <p className="bd-time">
      {fmt(now, 'HH:mm')}
      {secs && <span>:{fmt(now, 'ss')}</span>}
    </p>
  );
}

export function BoardClock({ now }: { now: Date }) {
  const { settings } = useApp();
  const on = settings.features.weather;
  const wx = useWeather(on ? settings.location.lat : undefined, on ? settings.location.lon : undefined, settings.tempUnit);
  const w = wx.data;
  const sky = skyAt(now, w?.sunrise, w?.sunset);
  return (
    <>
      <section className={`bd-card bd-clock${w ? ` sky-${skyTone(w.current.code, sky)}` : ''}`} aria-label="Heute im Überblick">
        {w && isWet(w.current.code) && <div className="sky-rain" aria-hidden />}
        <div>
          <h2 className="bd-greet">{greeting(now.getHours())}</h2>
          <Time secs={settings.display.showSeconds} />
        </div>
        {sky && <SkyArc sky={sky} />}
      </section>
      {on && !w && wx.isError && (
        <section className="bd-card bd-weather" aria-label="Wetter">
          <button type="button" className="bd-wx press" onClick={() => void wx.refetch()}>
            <CloudOff size={28} strokeWidth={1.75} aria-hidden />
            <small>Antippen versucht es noch einmal</small>
            <span>Wetter nicht erreichbar</span>
          </button>
        </section>
      )}
      {w && <BoardWeather w={w} />}
    </>
  );
}
