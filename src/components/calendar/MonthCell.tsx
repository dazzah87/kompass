import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { CalendarEvent } from '../../../shared/types';
import { useApp } from '../../ctx';
import { eventPeople, eventVars, fmt } from '../../lib/date';
import { fitCount } from '../../lib/layout';
import { isOver, pastLast } from '../../lib/nowNext';
import { splitSymbol } from '../../lib/titles';
import { cssVars } from '../ui';
import { Badges } from './Badges';
import { BizMark } from './BizMark';
import { ClashMark } from './ClashMark';

const MORE_H = 16;

/** Ein Tag im Monats-/2-Wochen-Raster: kompakte Eintraege (Zeit klein, Titel bis 2 Zeilen), so viele wie passen, sonst „+N“.
 *  `lines` (Monat am iPhone): nur Farbbalken je Termin – Titel wären dort unlesbar klein; Tippen öffnet den Tag. */
export function MonthCell({
  label,
  dayName,
  events,
  className,
  onOpenDay,
  bars = 0,
  style,
  week,
  lines = false,
  clashes,
  now,
}: {
  label: string;
  events: CalendarEvent[];
  className: string;
  onOpenDay: () => void;
  /** Ganzer Tag für VoiceOver, z. B. „Montag, 7. Dezember“ */
  dayName: string;
  /** Platz fuer so viele Balken mehrtaegiger Termine (liegen ueber den Kacheln, siehe MonthGrid) */
  bars?: number;
  style?: CSSProperties;
  /** Kalenderwoche (nur im Montag jeder Zeile, wenn eingeschaltet) */
  week?: string;
  lines?: boolean;
  /** Termine mit Überschneidung (⚠) */
  clashes?: Set<string>;
  /** nur heute: passt nicht alles, weicht zuerst, was schon vorbei ist */
  now?: Date;
}) {
  const { members, openEvent } = useApp();
  const cell = useRef<HTMLDivElement>(null);
  // null = alle zeigen und messen; Zahl = so viele passen
  const [shown, setShown] = useState<number | null>(null);
  // Passt nicht alles: erst enger setzen (Titel einzeilig), bevor „+N“ kommt – so nutzt der Monat die Kachelhöhe.
  // Reicht das heute nicht, rückt Vorbeies ans Ende und verschwindet zuerst hinter „+N“
  const [step, setStep] = useState<'normal' | 'dense' | 'cut'>('normal');
  const dense = step !== 'normal';
  const past = now ? events.filter((e) => isOver(e, now)).length : 0;
  const list = step === 'cut' && now ? pastLast(events, now) : events;

  // Neue Termine oder neue Groesse -> erneut messen (wieder mit normaler Größe beginnen)
  useLayoutEffect(() => {
    setShown(null);
    setStep('normal');
  }, [events, bars, past]);
  useLayoutEffect(() => {
    const el = cell.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setShown(null);
      setStep('normal');
    });
    ro.observe(el);
    // Schrift (Nunito) erst nach dem Messen geladen ⇒ Titel umbrechen anders, die Kachel selbst bleibt gleich groß
    // (kein ResizeObserver-Signal) – sonst bleibt ein falsches „+N“ bzw. ein abgeschnittener Termin stehen
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    const remeasure = () => setShown(null);
    fonts?.addEventListener?.('loadingdone', remeasure);
    return () => {
      ro.disconnect();
      fonts?.removeEventListener?.('loadingdone', remeasure);
    };
  }, []);
  // Messen, solange alle sichtbar sind (vor dem Zeichnen -> kein Flackern)
  useLayoutEffect(() => {
    const el = cell.current;
    if (shown !== null || !el) return;
    // Beim Wechsel Woche → Monat ist das Raster kurz vergrößert (Zoom-Übergang, calendar.css) – Bildschirm-Maße
    // daher auf die echte Größe zurückrechnen, sonst passen scheinbar weniger Termine („+1“ obwohl Platz ist)
    const box = el.getBoundingClientRect();
    const k = box.height > 0 ? el.offsetHeight / box.height : 1;
    const bottoms = [...el.querySelectorAll<HTMLElement>('.mchip')].map((c) => (c.getBoundingClientRect().bottom - box.top) * k);
    // „+N weitere“ steht als letzte Zeile unten (gut zu sehen, Antippen öffnet den Tag) und braucht dort Platz;
    // passt unter die Balken gar kein Eintrag, steht es neben der Tageszahl („.top“)
    const fit = fitCount(bottoms, el.clientHeight - 4, MORE_H);
    const next = step === 'normal' ? 'dense' : step === 'dense' && past ? 'cut' : null;
    if (fit < bottoms.length && next && !lines) {
      setStep(next);
      return;
    } // neu messen
    setShown(fit);
  }, [shown, step, past, lines]);
  const visible = shown === null ? list : list.slice(0, shown);

  return (
    // Kachel selbst ist nur für Finger antippbar (öffnet den Tag); für VoiceOver und Tastatur ist das die Tageszahl.
    // Vorher war die ganze Kachel ein Knopf mit Knöpfen darin – VoiceOver kam an die Termine kaum heran.
    <div ref={cell} className={`${className}${dense ? ' dense' : ''}`} style={style} onClick={onOpenDay}>
      <button
        className="d mday"
        aria-label={`${dayName}, Tag öffnen`}
        onClick={(x) => {
          x.stopPropagation();
          onOpenDay();
        }}
      >
        {label}
      </button>
      {week && (
        <span className="mkw" aria-label={`Kalenderwoche ${week}`}>
          <span className="mkw-l">KW </span>
          {week}
        </span>
      )}
      {bars > 0 && <span className="mbar-space" style={cssVars({ '--n': bars })} aria-hidden />}
      {lines && visible.map((e) => <span key={e.id} className="mchip mline" style={cssVars(eventVars(members, e))} aria-hidden />)}
      {lines && events.length > 0 && (
        <span className="sr-only">
          {events.map((e) => (e.allDay ? e.title : `${fmt(new Date(e.start), 'HH:mm')} ${e.title}`)).join(', ')}
        </span>
      )}
      {!lines &&
        visible.map((e) => (
          <button
            key={e.id}
            className={`mchip u-stripe${!dense && eventPeople(members, e).length > 1 ? ' duo' : ''}${clashes?.has(e.id) ? ' clash' : ''}`}
            style={cssVars(eventVars(members, e))}
            onClick={(x) => {
              x.stopPropagation();
              openEvent(e);
            }}
          >
            <span className="mwhen">
              {clashes?.has(e.id) && <ClashMark size={12} />}
              {!e.allDay && <span className="mt">{fmt(new Date(e.start), 'HH:mm')}</span>}
              {/* Koffer bei der Uhrzeit statt im Titel: in schmalen Kacheln bliebe sonst nur „💼 …“ */}
              <BizMark e={e} size={12} />
              <Badges e={e} members={members} size={dense ? 16 : 22} max={2} inline />
            </span>
            <span className="mtt">
              <Title text={e.title} />
            </span>
          </button>
        ))}
      {visible.length < events.length && (
        <span className={`mmore${!lines && visible.length === 0 ? ' top' : ''}`}>
          +{events.length - visible.length}
          {lines ? '' : ' weitere'}
        </span>
      )}
    </div>
  );
}

/** Titel mit Symbol vorn: Symbol samt geschützter Leerstelle in eigenem Element, das Wort danach trennt normal */
function Title({ text }: { text: string }) {
  const parts = splitSymbol(text);
  if (!parts) return <>{text}</>;
  return (
    <>
      <span className="sym">
        {parts[0]}
        {'\u00A0'}
      </span>
      {parts[1]}
    </>
  );
}
