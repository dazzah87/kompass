import { arcPoint, skyAt } from '../../lib/sky';

const MOON = 'M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401';

/** Sonnenbogen: tags die Sonne zwischen Auf- und Untergang, nachts der Mond */
export function SkyArc({ now, sunrise, sunset }: { now: Date; sunrise?: string; sunset?: string }) {
  const sky = skyAt(now, sunrise, sunset);
  if (!sky) return null;
  const { x, y } = arcPoint(sky.t);
  const text = sky.day ? `Sonnenaufgang ${sky.from}, Sonnenuntergang ${sky.to}` : `Nacht, Sonnenaufgang ${sky.to}`;
  return (
    <div className={`sky${sky.day ? '' : ' night'}`} role="img" aria-label={text}>
      <svg viewBox="0 0 200 84" aria-hidden>
        <path className="sky-way" d="M18 82A82 68 0 0 1 182 82" />
        <path className="sky-done" d={`M18 82A82 68 0 0 1 ${x} ${y}`} />
        <path className="sky-line" d="M4 82H196" />
        <circle className="sky-glow" cx={x} cy={y} r="17" />
        {sky.day ? (
          <circle className="sky-sun" cx={x} cy={y} r="10" />
        ) : (
          <>
            <circle className="sky-back" cx={x} cy={y} r="12" />
            <path className="sky-moon" d={MOON} transform={`translate(${x - 10} ${y - 10}) scale(.84)`} />
          </>
        )}
      </svg>
      <span>{sky.from}</span>
      <span>{sky.to}</span>
    </div>
  );
}
