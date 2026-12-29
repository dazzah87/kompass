// Startkarte links oben: Uhrzeit und Wetter in einem Block, der Hintergrund ist der Himmel (Tag, Dämmerung, Nacht, Regen).
// Oben Gruß, große Uhr und Sonnenbogen, darunter das Wetter, unten die nächsten Tage zum Antippen (BoardWeather.tsx).
import { useEffect, useState } from 'react';
import { CloudOff } from 'lucide-react';
import { useApp } from '../../ctx';
import { useNow, useWeather } from '../../hooks';
import { greeting } from '../../lib/board';
import { fmt } from '../../lib/date';
import { isWet, skyAt, skyTone } from '../../lib/sky';
import { BoardWeather } from './BoardWeather';
import { SkyArc } from './SkyArc';

/** So lange bleibt ein angetippter anderer Tag stehen, dann zeigt die Wand wieder heute */
const BACK_MS = 30_000;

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
  const [picked, setPicked] = useState(0);
  useEffect(() => {
    if (!picked) return;
    const t = window.setTimeout(() => setPicked(0), BACK_MS);
    return () => clearTimeout(t);
  }, [picked]);
  const other = picked ? w?.daily[picked] : undefined;
  const code = other?.code ?? w?.current.code;
  const sky = skyAt(now, w?.sunrise, w?.sunset);
  const tone = code === undefined ? '' : ` sky-${skyTone(code, other ? null : sky)}`;
  return (
    <section className={`bd-card bd-clock${tone}`} aria-label="Heute im Überblick">
      {code !== undefined && isWet(code) && <div className="sky-rain" aria-hidden />}
      <div className="bd-top">
        <div>
          <h2 className="bd-greet">{greeting(now.getHours())}</h2>
          <Time secs={settings.display.showSeconds} />
        </div>
        {sky && <SkyArc sky={sky} />}
      </div>
      {on && !w && wx.isError && (
        <button type="button" className="bd-wx press" onClick={() => void wx.refetch()}>
          <CloudOff size={28} strokeWidth={1.75} aria-hidden />
          <span>
            Wetter nicht erreichbar
            <small>Antippen versucht es noch einmal</small>
          </span>
        </button>
      )}
      {w && <BoardWeather w={w} picked={other ? picked : 0} onPick={setPicked} />}
    </section>
  );
}
