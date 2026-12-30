// Wetter unter der Startkarte: ein Widget. Links heute (Antippen öffnet die Vorhersage), rechts die nächsten drei Tage.
// Antippen eines Tages zeigt sein Wetter links, noch einmal antippen oder warten führt zurück zu heute.
import { useEffect, useState } from 'react';
import { useApp } from '../../ctx';
import { usePopoverAnchor } from '../../hooks';
import { fmt, parseKey } from '../../lib/date';
import { describe, isWet, type Weather } from '../../lib/weather';
import { WeatherPop } from '../header/WeatherPop';

/** So lange bleibt ein angetippter anderer Tag stehen, dann zeigt die Wand wieder heute */
const BACK_MS = 30_000;
/** Ab dieser Wahrscheinlichkeit (%) steht der Regen dabei, darunter wäre er nur eine Zahl mehr */
const RAIN_FROM = 30;

export function BoardWeather({ w }: { w: Weather }) {
  const { settings } = useApp();
  const pop = usePopoverAnchor();
  const [picked, setPicked] = useState(0);
  useEffect(() => {
    if (!picked) return;
    const t = window.setTimeout(() => setPicked(0), BACK_MS);
    return () => clearTimeout(t);
  }, [picked]);
  const day = w.daily[picked];
  const now = describe(w.current.code, w.current.isDay);
  const cur = picked && day ? describe(day.code) : now;
  const temp = Math.round(picked && day ? day.max : w.current.temp);
  // „Bedeckt“ ist jetzt, der Regen kommt noch: ohne „später“ widersprächen sich beide
  const rain = !picked && !isWet(w.current.code) ? 'später Regen' : 'Regen';
  const name = picked && day ? fmt(parseKey(day.date), 'EEEE') : '';
  const span = day && (name ? `nachts ${Math.round(day.min)}°` : `bis ${Math.round(day.max)}°`);
  const wet = day && day.rain >= RAIN_FROM && `${rain} ${day.rain} %`;
  const spoken = [`${temp}°`, span, wet, cur.label, settings.location.name].filter(Boolean).join(', ');
  return (
    <section className="bd-card bd-weather" aria-label="Wetter">
      <button
        type="button"
        className="bd-wx press"
        onPointerDown={pop.onPointerDown}
        onClick={pop.toggle}
        aria-expanded={!!pop.anchor}
        aria-label={`Wetter${name && ` am ${name}`}: ${spoken}. Vorhersage zeigen`}
      >
        <cur.icon size={28} strokeWidth={1.75} aria-hidden />
        <b>{temp}°</b>
        {day && (
          <small>
            {span}
            {wet && <i>{wet}</i>}
          </small>
        )}
        <span>{name ? `${name}: ${cur.label}` : cur.label}</span>
      </button>
      {pop.anchor && <WeatherPop d={w} anchor={pop.anchor} onClose={pop.close} />}
      <ul className="bd-days">
        {w.daily.slice(1, 4).map((d, n) => {
          const i = n + 1;
          const D = describe(d.code);
          const max = `${Math.round(d.max)}°`;
          return (
            <li key={d.date}>
              <button
                type="button"
                aria-pressed={i === picked}
                aria-label={`${fmt(parseKey(d.date), 'EEEE')}: ${max}, ${D.label}`}
                onClick={() => setPicked(i === picked ? 0 : i)}
              >
                {fmt(parseKey(d.date), 'EEEEEE')}
                <D.icon size={20} aria-hidden />
                <b>{max}</b>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
