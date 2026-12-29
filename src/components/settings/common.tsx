import { useId, useState, type ReactNode } from 'react';
import { Info } from 'lucide-react';
import type { Role } from '../../../shared/types';
import type { Choice } from '../../lib/choices';
import { hourOptions } from '../../lib/hours';
import { Reveal } from '../Reveal';
import { SlideMark } from '../SlideMark';

export const ROLE_LABEL: Record<Role, string> = { admin: 'Verwalter', member: 'Elternteil', display: 'Wand-iPad' };

export function Card({
  title,
  children,
  hint,
  info,
  action,
  id,
}: {
  title: string;
  children?: ReactNode;
  /** Ein kurzer Satz, immer sichtbar */
  hint?: ReactNode;
  /** Ausführliches: klappt erst beim Tippen auf das Info-Zeichen auf */
  info?: ReactNode;
  /** Rechts neben dem Titel: Hauptschalter oder Knopf der ganzen Karte */
  action?: ReactNode;
  id?: string;
}) {
  const more = useInfo(title, info);
  return (
    <section className="card" id={id}>
      <div className="card-head">
        <div className="set-title grow">
          <h2>{title}</h2>
          {more.button}
        </div>
        {action}
      </div>
      {hint && <p className="hint u-mt-n2">{hint}</p>}
      {more.text}
      {children}
    </section>
  );
}

/** Info-Zeichen neben einem Titel und der Text, den es aufklappt */
function useInfo(title: string, info: ReactNode) {
  const [open, setOpen] = useState(false);
  const id = useId();
  if (!info) return { button: null, text: null };
  return {
    button: (
      <button
        type="button"
        className="info-btn"
        aria-label={`Mehr zu ${title}`}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
      >
        <Info size={20} aria-hidden />
      </button>
    ),
    text: (
      <Reveal open={open} id={id}>
        <div className="info-text">{info}</div>
      </Reveal>
    ),
  };
}

/** Eine Einstellungs-Zeile: Titel/Erklaerung links, Bedienelement rechts.
 *  `family`: gilt fuer alle Geraete der Familie (sonst nur dieses Geraet) – kleines Schild am Titel. */
export function SetRow({
  title,
  hint,
  info,
  family,
  children,
}: {
  title: string;
  hint?: ReactNode;
  info?: ReactNode;
  family?: boolean;
  children?: ReactNode;
}) {
  const more = useInfo(title, info);
  return (
    <div className="set-row">
      <div className="grow">
        <div className="set-title">
          <b>
            {title}
            {family && <span className="scope">Alle Geräte</span>}
          </b>
          {more.button}
        </div>
        {hint && <span className="hint">{hint}</span>}
        {more.text}
      </div>
      {children}
    </div>
  );
}

/** Segment-Auswahl (wie iOS) */
export function Seg<T extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  return (
    <SlideMark className="seg" role="radiogroup" aria-label={label}>
      {options.map(([v, label]) => (
        <button
          key={String(v)}
          type="button"
          role="radio"
          aria-checked={value === v}
          className={value === v ? 'on' : ''}
          onClick={() => onChange(v)}
        >
          {label}
        </button>
      ))}
    </SlideMark>
  );
}

export function NumberInput({
  value,
  min,
  max,
  onChange,
  label,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  label: string;
}) {
  return (
    <input
      key={value}
      className="num-input"
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      defaultValue={value}
      aria-label={label}
      onBlur={(e) => {
        const v = Number(e.target.value);
        if (Number.isInteger(v) && v >= min && v <= max && v !== value) onChange(v);
        else e.target.value = String(value);
      }}
    />
  );
}

/** Zahl als Auswahl mit ganzen Wörtern („nach 5 Minuten“, src/lib/choices.ts) statt Zahlenfeld */
export function ChoiceSelect({
  value,
  choices,
  onChange,
  label,
}: {
  value: number;
  choices: Choice[];
  onChange: (v: number) => void;
  label: string;
}) {
  return (
    <select className="inline-input" value={value} aria-label={label} onChange={(e) => onChange(Number(e.target.value))}>
      {choices.map(([v, text]) => (
        <option key={v} value={v}>
          {text}
        </option>
      ))}
    </select>
  );
}

/** Stunde als Auswahl (am iPhone/iPad das Drehrad) statt Zahlenfeld mit Tastatur */
export function HourSelect({
  value,
  min,
  max,
  onChange,
  label,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  label: string;
}) {
  return (
    <select
      className="inline-input hour-select"
      value={value}
      aria-label={label}
      onChange={(e) => {
        const v = Number(e.target.value);
        if (v !== value) onChange(v);
      }}
    >
      {hourOptions(min, max).map(([h, text]) => (
        <option key={h} value={h}>
          {text}
        </option>
      ))}
    </select>
  );
}

/** Zeitspanne „von 06:00 bis 22:00 Uhr“ – beschriftet statt zwei nackter Felder */
export function HourRange({
  from,
  to,
  min = [0, 0],
  max = [23, 23],
  onFrom,
  onTo,
  label,
}: {
  from: number;
  to: number;
  min?: [number, number];
  max?: [number, number];
  onFrom: (v: number) => void;
  onTo: (v: number) => void;
  label: string;
}) {
  return (
    <span className="hour-range">
      von <HourSelect value={from} min={min[0]} max={max[0]} label={`${label} von`} onChange={onFrom} />
      bis <HourSelect value={to} min={min[1]} max={max[1]} label={`${label} bis`} onChange={onTo} /> Uhr
    </span>
  );
}
