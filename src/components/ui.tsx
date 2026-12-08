import { initialOf, initialsOf } from '../../shared/initial';
import { cloneElement, useContext, useEffect, useId, useLayoutEffect, useRef, type CSSProperties, type ReactElement, type ReactNode } from 'react';
import { AlertTriangle, Check, X } from 'lucide-react';
import type { Member } from '../../shared/types';
import { photoUrl } from '../lib/photo';
import { Ctx } from '../ctx';
import { createPortal } from 'react-dom';
import { useDialog, useTopLayerHost } from '../hooks/dialog';

/** Ueberlagerungen (Menues, Meldungen, Ruhebild) direkt in <body> bzw. ins oberste offene Fenster: so bleiben sie
 *  bildschirmfuellend, auch wenn der Knopf in einer Karte mit eigenem Positionsrahmen sitzt (container-type, transform …),
 *  und liegen nicht unter einem Fenster (<dialog> macht alles außerhalb unerreichbar). */
export const overlay = (node: ReactNode) => <Overlay>{node}</Overlay>;
function Overlay({ children }: { children: ReactNode }) { return createPortal(children, useTopLayerHost()); }

export const cssVars = (v: Record<string, string | number | undefined>) => v as CSSProperties;

export function Avatar({ member, size = 32, onClick, on, label }: {
  member?: Member | null; size?: number; onClick?: () => void; on?: boolean; label?: string;
}) {
  const style = cssVars({ '--s': `${size}px`, '--c': member?.color });
  const cls = `avatar${on ? ' on' : ''}`;
  const content = member ? <Face member={member} /> : <span className="fam">{label ?? 'Alle'}</span>;
  return onClick
    ? <button type="button" className={cls} style={style} onClick={onClick} aria-label={member?.name ?? 'Familie'} aria-pressed={on}>{content}</button>
    : <span className={cls} style={style}>{content}</span>;
}

/** Foto der Person (falls vorhanden), sonst ihr Emoji */
/** Kürzel einmal je Personenliste berechnen (Face steht oft dutzendfach auf dem Bildschirm) */
const cache = new WeakMap<object, Map<string, string>>();
function initials(members: Member[] | undefined): Map<string, string> {
  if (!members) return new Map();
  let m = cache.get(members);
  if (!m) { m = initialsOf(members); cache.set(members, m); }
  return m;
}

export function Face({ member }: { member: Member }) {
  const all = useContext(Ctx)?.members;
  if (member.photo) return <img className="photo" src={photoUrl(member.id, member.photo)} alt={member.name} draggable={false} />;
  // ohne Foto und Symbol: Anfangsbuchstabe auf der Personenfarbe
  if (member.emoji) return <>{member.emoji}</>;
  return <span className="initial" aria-hidden>{initials(all).get(member.id) ?? initialOf(member.name)}</span>;
}

/** Avatar mit Fortschrittsring (z. B. erledigte Aufgaben heute).
 *  Als Filter: `pressed` = an/aus für Vorleser, `active` = hervorgehoben („Alle“), `picked` = Haken-Abzeichen. */
export function RingAvatar({ color, progress, children, onClick, dim, label, tag, pressed, active, picked, ring = true }: {
  color: string; progress: number; /** false = nur das Bild, ohne Fortschrittsring (Kopfzeile) */ ring?: boolean; children: ReactNode; onClick?: () => void; dim?: boolean; label: string; tag?: string;
  pressed?: boolean; active?: boolean; picked?: boolean;
}) {
  // Ring 5,5 px breit (Ansicht 62 px), liegt bündig am Rand: r = 31 − 5,5/2
  const w = 5.5;
  const r = 31 - w / 2;
  const c = 2 * Math.PI * r;
  return (
    <button type="button" className={`ring-btn press${ring ? '' : ' plain'}${dim ? ' dim' : ''}${active ? ' active' : ''}`} onClick={onClick} aria-label={label} title={label} aria-pressed={pressed} style={cssVars({ '--c': color })}>
      {ring && <svg className="ring" viewBox="0 0 62 62" width="100%" height="100%">
        <circle cx="31" cy="31" r={r} fill="none" stroke="var(--line-2)" strokeWidth={w} />
        {progress > 0 && (
          <circle cx="31" cy="31" r={r} fill="none" strokeWidth={w} strokeLinecap="round" style={{ stroke: 'var(--cr)' }}
            strokeDasharray={`${c * Math.min(1, progress)} ${c}`} />
        )}
      </svg>}
      <span className="face" style={cssVars({ '--c': color })}>{children}</span>
      {tag && <span className="tag">{tag}</span>}
      {picked && <span className="ring-badge" aria-hidden><Check size={12} strokeWidth={3.5} /></span>}
    </button>
  );
}

/** Fenster: natives <dialog> über der ganzen Seite (Hintergrund abgedunkelt; daneben tippen oder Escape schließt) */
export function Modal({ title, onClose, children, color, wide }: { title: ReactNode; onClose: () => void; children: ReactNode; color?: string; wide?: boolean }) {
  const ref = useDialog(onClose);
  const id = useId(); // Überschrift = Name des Fensters (VoiceOver, Tests)
  return createPortal(
    <dialog ref={ref} className="modal-bg" aria-labelledby={id} onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }}>
      {/* Farbe der Person als gerader Streifen oben – vom runden Rand sauber abgeschnitten (kein Bogen über dem Fenster) */}
      <div className={`modal${wide ? ' wide' : ''}`} style={color ? { background: `linear-gradient(${color} 0 6px, var(--app) 0)` } : undefined}>
        <div className="row sp u-mb-8 u-nowrap">
          <h3 id={id}>{title}</h3>
          <button className="btn ghost icon close-btn" onClick={onClose} aria-label="Schließen"><X size={20} /></button>
        </div>
        {children}
      </div>
    </dialog>,
    document.body,
  );
}

/** Kleines Menü am Knopf: natives popover (oberste Ebene, Esc und Tippen daneben schließen), Lage per CSS Anchor
 *  Positioning am Knopf – klappt am Rand des Bildschirms selbst um (forms.css). */
export function Popover({ anchor, onClose, children, className, up }: {
  anchor: HTMLElement | null; onClose: () => void; children: ReactNode; className?: string; up?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.showPopover({ source: anchor ?? undefined });
    // Tastatur/VoiceOver: Fokus ins Menü, beim Schließen zurück zum Knopf
    el.querySelector<HTMLElement>('button, a[href], input')?.focus({ preventScroll: true });
    const onToggle = (e: ToggleEvent) => { if (e.newState === 'closed') close.current(); };
    el.addEventListener('toggle', onToggle);
    return () => {
      el.removeEventListener('toggle', onToggle);
      if (el.matches(':popover-open')) el.hidePopover();
      if (anchor?.isConnected) anchor.focus({ preventScroll: true });
    };
  }, [anchor]);
  return overlay(<div ref={ref} popover="auto" className={`popover${up ? ' up' : ''} ${className ?? ''}`}>{children}</div>);
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" className={`switch${on ? ' on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />;
}

/** Auswahl: Familie (null) oder ein Mitglied */
export function MemberPicker({ members, value, onChange, size = 44 }: {
  members: Member[]; value: string | null; onChange: (v: string | null) => void; size?: number;
}) {
  return (
    <div className="member-pick">
      <Avatar size={size} on={value === null} onClick={() => onChange(null)} label="Alle" />
      {members.map((m) => <Avatar key={m.id} member={m} size={size} on={value === m.id} onClick={() => onChange(m.id)} />)}
    </div>
  );
}

/** Mehrfachauswahl von Personen; keine Auswahl = ganze Familie („Alle“ ausblendbar, wo es keine Familie gibt) */
export function MultiMemberPicker({ members, value, onChange, size = 44, all = true }: {
  members: Member[]; value: string[]; onChange: (v: string[]) => void; size?: number; all?: boolean;
}) {
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return (
    <div className="member-pick">
      {all && <Avatar size={size} on={value.length === 0} onClick={() => onChange([])} label="Alle" />}
      {members.map((m) => <Avatar key={m.id} member={m} size={size} on={value.includes(m.id)} onClick={() => toggle(m.id)} />)}
    </div>
  );
}

/** Meldung unten am Bildschirm, optional mit "Rueckgaengig". VoiceOver hört sie über ariaNotify: eine Live-Region,
 *  die erst mit dem Text entsteht, wird oft nicht angesagt. */
export function ToastBar({ text, onUndo, onClose }: { text: string; onUndo?: () => void; onClose: () => void }) {
  const undo = Boolean(onUndo);
  useEffect(() => { document.ariaNotify?.(undo ? `${text}. Rückgängig möglich.` : text); }, [text, undo]);
  return overlay(
    <div className="toast">
      <span>{text}</span>
      {onUndo && <button className="btn sm" onClick={() => { onClose(); onUndo(); }}>Rückgängig</button>}
    </div>
  );
}

/** Beschriftetes Eingabefeld: <label> per id mit dem Feld verbunden – VoiceOver liest den Namen vor, Antippen der
 *  Beschriftung setzt den Cursor ins Feld. Genau ein Kind (input, select, textarea). */
export function Field({ label, children }: { label: ReactNode; children: ReactElement<{ id?: string }> }) {
  const id = useId();
  return <div className="field"><label htmlFor={id}>{label}</label>{cloneElement(children, { id })}</div>;
}

/** Beschriftete Gruppe ohne einzelnes Feld (Personenauswahl, Farben, Umschalter …): Name für die ganze Gruppe */
export function FieldGroup({ label, children }: { label: ReactNode; children: ReactNode }) {
  const id = useId();
  return <div className="field" role="group" aria-labelledby={id}><span className="field-label" id={id}>{label}</span>{children}</div>;
}

/** Warnung im Formular: Symbol, fetter Kernsatz, danach die Erklärung */
export function WarnNote({ title, children, alert, testId }: { title: string; children?: ReactNode; alert?: boolean; testId?: string }) {
  return (
    <div className="note warn" role={alert ? 'alert' : 'status'} data-testid={testId}>
      <AlertTriangle size={15} aria-hidden /> <b>{title}</b>{children ? <> {children}</> : null}
    </div>
  );
}
