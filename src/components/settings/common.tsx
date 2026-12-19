import type { ReactNode } from 'react';
import type { Role } from '../../../shared/types';
import { ApiError } from '../../api';
import { hourOptions } from '../../lib/hours';
import { REACH_HINT } from '../../lib/contact';

export const errMsg = (e: unknown) =>
  e instanceof ApiError
    ? e.message
    : e instanceof TypeError
      ? `Der Kompass-Rechner antwortet nicht. ${REACH_HINT} Dann gleich noch einmal versuchen.`
      : 'Das hat nicht geklappt. Bitte noch einmal tippen.';
export const ROLE_LABEL: Record<Role, string> = { admin: 'Verwalter', member: 'Elternteil', display: 'Wand-iPad' };

export function Card({ title, children, hint, id }: { title: string; children: ReactNode; hint?: ReactNode; id?: string }) {
  return (
    <section className="card" id={id}>
      <div className="card-head">
        <h2>{title}</h2>
      </div>
      {hint && <p className="hint u-mt-n2">{hint}</p>}
      {children}
    </section>
  );
}

/** Eine Einstellungs-Zeile: Titel/Erklaerung links, Bedienelement rechts.
 *  `family`: gilt fuer alle Geraete der Familie (sonst nur dieses Geraet) – kleines Schild am Titel. */
export function SetRow({ title, hint, family, children }: { title: string; hint?: ReactNode; family?: boolean; children: ReactNode }) {
  return (
    <div className="set-row">
      <div className="grow">
        <b>
          {title}
          {family && <span className="scope">Alle Geräte</span>}
        </b>
        {hint && <span className="hint">{hint}</span>}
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
}: {
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  return (
    <div className="seg" role="radiogroup">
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
    </div>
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
