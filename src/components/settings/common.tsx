import type { ReactNode } from 'react';
import type { Role } from '../../../shared/types';
import { ApiError } from '../../api';

export const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : 'Fehler – bitte erneut versuchen');
export const ROLE_LABEL: Record<Role, string> = { admin: 'Superadmin', member: 'Elternteil', display: 'Wand-Display' };

export function Card({ title, children, hint }: { title: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <section className="card">
      <div className="card-head"><h2>{title}</h2></div>
      {hint && <p className="hint" style={{ marginTop: -4 }}>{hint}</p>}
      {children}
    </section>
  );
}

/** Eine Einstellungs-Zeile: Titel/Erklaerung links, Bedienelement rechts */
export function SetRow({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="set-row">
      <div className="grow"><b>{title}</b>{hint && <span className="hint">{hint}</span>}</div>
      {children}
    </div>
  );
}

/** Segment-Auswahl (wie iOS) */
export function Seg<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="radiogroup">
      {options.map(([v, label]) => (
        <button key={String(v)} type="button" role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{label}</button>
      ))}
    </div>
  );
}

export function NumberInput({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (v: number) => void; label: string }) {
  return (
    <input key={value} className="num-input" type="number" inputMode="numeric" min={min} max={max} defaultValue={value} aria-label={label}
      onBlur={(e) => {
        const v = Number(e.target.value);
        if (Number.isInteger(v) && v >= min && v <= max && v !== value) onChange(v);
        else e.target.value = String(value);
      }} />
  );
}
