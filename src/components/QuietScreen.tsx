// Ruhemodus nachts (Wand-Display): nach 2 Min. ohne Beruehrung grosse, gedimmte Uhr + der naechste Termin. Tippen weckt.
// Solange es zu sehen ist, haelt Kompass das Display nicht wach: die automatische Sperre des iPads schaltet es aus.
// Ausnahme Familienfotos (Einstellungen → Anzeige → Nachts): in der ersten Stunde der Ruhezeit laeuft eine Diashow und
// das Display bleibt dafuer wach; danach wie oben.
import { useEffect, useMemo, useRef, useState } from 'react';
import { addDays, startOfDay } from 'date-fns';
import { useApp } from '../ctx';
import { useEvents, useNow } from '../hooks';
import { fmt } from '../lib/date';
import { photoHour } from '../../shared/album';
import { DEFAULT_SETTINGS } from '../../shared/settings';
import { inQuiet, nextUp, quietEnabled } from '../lib/quiet';
import { setResting } from '../lib/system';
import { QuietPhotos } from './QuietPhotos';
import { overlay } from './ui';

export const QUIET_IDLE_MS = 2 * 60_000;

export function QuietScreen() {
  const { settings, prefs, me } = useApp();
  const now = useNow(30_000);
  const [last, setLast] = useState(() => Date.now());
  const shown = useRef(false);
  useEffect(() => {
    // jede Beruehrung zaehlt als Aktivitaet – ausser auf dem Ruhebild selbst (das weckt per Klick, s. u.)
    const touch = () => {
      if (!shown.current) setLast(Date.now());
    };
    window.addEventListener('pointerdown', touch, { passive: true, capture: true });
    return () => window.removeEventListener('pointerdown', touch, { capture: true });
  }, []);
  const on = quietEnabled(prefs.quiet, me.role) && inQuiet(now.getHours(), settings.display.quiet) && +now - last >= QUIET_IDLE_MS;
  // fuer den Beruehrungs-Zuhoerer merken, ob das Ruhebild gerade zu sehen ist (nicht waehrend des Renderns setzen)
  useEffect(() => {
    shown.current = on;
  }, [on]);
  const album = settings.display.photos ?? DEFAULT_SETTINGS.display.photos; // gemerkter Stand von vor dem Update
  const photos = on && album.on && album.ids.length > 0 && photoHour(now.getHours(), settings.display.quiet);
  // Ruhebild: Wachhaltung freigeben, damit die automatische Sperre des iPads den Bildschirm ausschaltet (spart Akku) –
  // waehrend der Fotos nicht, sonst saehe sie niemand; danach geht das Display wie gewohnt aus
  useEffect(() => {
    setResting(on && !photos);
  }, [on, photos]);
  useEffect(() => () => setResting(false), []);
  const today = useMemo(() => startOfDay(now), [now]);
  const events = useEvents(today, addDays(today, 1));
  if (!on) return null;
  const next = nextUp(events.data ?? [], now);
  return overlay(
    <div
      className={photos ? 'quiet with-photos' : 'quiet'}
      role="button"
      aria-label="Ruhemodus – tippen zum Aufwecken"
      data-testid="quiet"
      // Wecken erst beim Klick: so landet das Tippen nicht auf dem Kalender darunter
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setResting(false);
        setLast(Date.now());
      }}
    >
      {photos && <QuietPhotos ids={album.ids} now={now} />}
      <div className="quiet-time">{fmt(now, 'HH:mm')}</div>
      <div className="quiet-date">{fmt(now, 'EEEE, d. MMMM')}</div>
      {next && (
        <div className="quiet-next">
          <span>
            {next.day === 'morgen' ? 'Morgen' : 'Heute'}
            {next.e.allDay ? '' : ` ${fmt(new Date(next.e.start), 'HH:mm')}`}
          </span>{' '}
          {next.e.title}
        </div>
      )}
    </div>,
  );
}
