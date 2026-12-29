import { useState } from 'react';
import { Sunrise, Sunset } from 'lucide-react';
import { arcPoint, type Sky } from '../../lib/sky';
import { reducedMotion } from '../../lib/starFlight';

const MOON = 'M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401';

/** Radius des Scheins im Bild (200 × 84); Breite und Höhe dazu in sky.css */
const GLOW = 17;

/** Sonnenbogen: tags die Sonne zwischen Auf- und Untergang, nachts der Mond. Beim Öffnen wandert sie vom Horizont an ihren Platz
 *  (SVG-Bewegung statt CSS: gleiche Bahn auch in Safari 16; ohne sie steht die Sonne einfach dort), danach atmet nur der Schein.
 *  Der Schein liegt als eigenes Element hinter dem Bild: Bewegung innerhalb eines SVG malt Safari auf dem Hauptprozessor
 *  Bild für Bild neu, am Wand-iPad den ganzen Tag. So übernimmt sie der Grafikchip. */
export function SkyArc({ sky }: { sky: Sky }) {
  const [From, To] = sky.day ? [Sunrise, Sunset] : [Sunset, Sunrise];
  const [moves] = useState(() => !reducedMotion());
  const { x, y } = arcPoint(sky.t);
  const text = sky.day ? `Sonnenaufgang ${sky.from}, Sonnenuntergang ${sky.to}` : `Nacht, Sonnenaufgang ${sky.to}`;
  return (
    <div className={`sky${sky.day ? '' : ' night'}`} role="img" aria-label={text}>
      <div className="sky-air" aria-hidden>
        <i className="sky-glow" style={{ left: `${(x - GLOW) / 2}%`, top: `${((y - GLOW) / 84) * 100}%` }} />
      </div>
      <svg viewBox="0 0 200 84" aria-hidden>
        <clipPath id="sky-horizon">
          <path d="M-20-20H220V82H-20z" />
        </clipPath>
        <linearGradient id="sky-fade" x1="0" y1="14" x2="0" y2="82" gradientUnits="userSpaceOnUse">
          <stop className="sky-tint" offset="0" stopOpacity=".42" />
          <stop className="sky-tint" offset="1" stopOpacity=".08" />
        </linearGradient>
        <path className="sky-area" fill="url(#sky-fade)" d={`M18 82A82 68 0 0 1 ${x} ${y}V82Z`} />
        <path className="sky-way" d="M18 82A82 68 0 0 1 182 82" />
        <path className="sky-done" pathLength={1} d={`M18 82A82 68 0 0 1 ${x} ${y}`} />
        <path className="sky-line" d="M0 82H200" />
        <circle className="sky-end" cx="18" cy="82" r="4" />
        <circle className="sky-end" cx="182" cy="82" r="4" />
        <g clipPath="url(#sky-horizon)">
          <g>
            {moves && (
              <animateMotion
                dur="1.6s"
                calcMode="spline"
                keyTimes="0;1"
                keySplines=".2 .7 .2 1"
                path={`M${18 - x} ${82 - y}A82 68 0 0 1 0 0`}
              />
            )}
            {sky.day ? (
              <circle className="sky-sun" cx={x} cy={y} r="10" />
            ) : (
              <>
                <circle className="sky-back" cx={x} cy={y} r="12" />
                <path className="sky-moon" d={MOON} transform={`translate(${x - 10} ${y - 10}) scale(.84)`} />
              </>
            )}
          </g>
        </g>
      </svg>
      <span>
        <From size={12} strokeWidth={2.5} aria-hidden /> {sky.from}
      </span>
      <span>
        <To size={12} strokeWidth={2.5} aria-hidden /> {sky.to}
      </span>
    </div>
  );
}
