import { useMemo, useState } from 'react';
import { ArrowLeftToLine, CalendarRange, ChevronDown, ChevronLeft, Droplets, Search, Settings as Gear, Sunrise, Sunset, Users, Wind } from 'lucide-react';
import type { CalView } from '../../shared/types';
import { useApp } from '../ctx';
import { useNow, useTodos, useWeather } from '../hooks';
import { VIEW_LABEL, fmt, periodLabel, periodStart, shiftPeriod } from '../lib/date';
import { describe } from '../lib/weather';
import { Popover, RingAvatar } from './ui';

const TITLES = { calendar: '', chores: 'Aufgaben', lists: 'Listen', meals: 'Essensplan', settings: 'Einstellungen' } as const;

function CalendarControls() {
  const { cal, setCal, compact, weekStart: ws, settings } = useApp();
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const views: CalView[] = compact ? ['day', '3day', 'week', 'month'] : ['day', '3day', 'workweek', 'week', 'month'];
  const pills = [0, 1, 2].slice(0, compact ? 1 : 3).map((i) => shiftPeriod(cal.mode, cal.anchor, i, ws));
  const atToday = +periodStart(cal.mode, cal.anchor, ws) === +periodStart(cal.mode, new Date(), ws);
  const weekish = cal.mode === 'week' || cal.mode === 'workweek';
  const label = (d: Date) => (settings.calendar.showWeekNumbers && weekish && !compact ? `KW ${fmt(periodStart(cal.mode, d, ws), 'I')} · ` : '') + periodLabel(cal.mode, d, ws);
  return (
    <div className="hdr-ctrl">
      <button className="ctl press" onClick={() => setCal({ anchor: new Date() })} aria-label="Heute" title="Heute" style={atToday ? undefined : { color: 'var(--accent)' }}>
        <ArrowLeftToLine size={18} />
      </button>
      <button className="ctl press" onClick={(e) => setMenu(e.currentTarget)} aria-label="Ansicht">
        <CalendarRange size={18} /> {VIEW_LABEL[cal.mode]} <ChevronDown size={14} />
      </button>
      <button className="ctl press" onClick={() => setCal({ anchor: shiftPeriod(cal.mode, cal.anchor, -1, ws) })} aria-label="Zurück"><ChevronLeft size={18} /></button>
      <div className="pills">
        {pills.map((p, i) => (
          <button key={+p} className={`pill press${i === 0 ? ' on' : ''}`} onClick={() => setCal({ anchor: p })}>{label(p)}</button>
        ))}
      </div>
      {menu && (
        <Popover anchor={menu} onClose={() => setMenu(null)}>
          {views.map((m) => (
            <button key={m} className={`menu-item${cal.mode === m ? ' on' : ''}`} onClick={() => { setCal({ mode: m }); setMenu(null); }}>{VIEW_LABEL[m]}</button>
          ))}
        </Popover>
      )}
    </div>
  );
}

function WeatherChip() {
  const { settings } = useApp();
  const w = useWeather(settings.location.lat, settings.location.lon, settings.tempUnit);
  const [open, setOpen] = useState<HTMLElement | null>(null);
  if (!w.data) return null;
  const d = w.data;
  const cur = describe(d.current.code, d.current.isDay);
  return (
    <>
      <button className="wx-chip press" onClick={(e) => setOpen(e.currentTarget)} aria-label="Wetter">
        <cur.icon size={24} strokeWidth={2} /> {Math.round(d.current.temp)}°
      </button>
      {open && (
        <Popover anchor={open} onClose={() => setOpen(null)} className="wx-pop">
          <div className="muted" style={{ fontWeight: 700, fontSize: 13 }}>{settings.location.name}</div>
          <div className="wx-now">
            <cur.icon size={56} strokeWidth={1.6} color="var(--accent)" />
            <div className="temp">{Math.round(d.current.temp)}°</div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 18 }}>{cur.label}</div>
              <div className="hint">Gefühlt {Math.round(d.current.feels)}°</div>
            </div>
          </div>
          <div className="hint" style={{ display: 'flex', gap: 12, marginTop: 6 }}>
            <span><Droplets size={13} /> {d.daily[0].rain}%</span><span><Wind size={13} /> {Math.round(d.current.wind)} km/h</span>
            <span><Sunrise size={13} /> {d.sunrise.slice(11, 16)}</span><span><Sunset size={13} /> {d.sunset.slice(11, 16)}</span>
          </div>
          <div className="wx-days">
            {d.daily.slice(1, 6).map((day) => {
              const x = describe(day.code);
              return (
                <div className="wx-day" key={day.date}>
                  <b>{fmt(new Date(day.date + 'T12:00'), 'EEE')}</b>
                  <x.icon size={24} strokeWidth={1.8} />
                  <span><strong>{Math.round(day.max)}°</strong> <span className="muted">{Math.round(day.min)}°</span></span>
                </div>
              );
            })}
          </div>
        </Popover>
      )}
    </>
  );
}

/** Personen rechts: Ring = Anteil erledigter Aufgaben; Tippen filtert die Anzeige. */
function FamilyBar() {
  const { members, filter, toggleFilter, clearFilter } = useApp();
  const todos = useTodos();
  const progress = useMemo(() => {
    const chores = (todos.data ?? []).filter((t) => t.list === 'chores');
    const of = (id: string | null) => {
      const mine = chores.filter((t) => (id === null ? true : t.memberId === id));
      return mine.length ? mine.filter((t) => t.done).length / mine.length : 0;
    };
    return { all: of(null), by: Object.fromEntries(members.map((m) => [m.id, of(m.id)])) as Record<string, number> };
  }, [todos.data, members]);
  return (
    <>
      <RingAvatar color="var(--muted)" progress={progress.all} onClick={clearFilter} dim={filter.length > 0} label="Alle anzeigen">
        <Users size={24} strokeWidth={2} />
      </RingAvatar>
      {members.map((m) => (
        <RingAvatar key={m.id} color={m.color} progress={progress.by[m.id]} onClick={() => toggleFilter(m.id)}
          dim={filter.length > 0 && !filter.includes(m.id)} label={m.name}>
          {m.emoji}
        </RingAvatar>
      ))}
    </>
  );
}

export function Header({ online }: { online: boolean }) {
  const { settings, view, go, compact, openSearch } = useApp();
  const secs = settings.display.showSeconds;
  const now = useNow(secs ? 1000 : 10_000);
  return (
    <header className="hdr">
      <div style={{ minWidth: 0 }}>
        <div className="hdr-title">
          <span className="clock">{fmt(now, 'HH:mm')}{secs && <span className="sec">:{fmt(now, 'ss')}</span>}</span>
          <span className="bar">|</span>
          <span>{TITLES[view] || settings.familyName}</span>
          {!online && <span className="live-dot" title="Keine Live-Verbindung" />}
        </div>
        {view === 'calendar'
          ? <CalendarControls />
          : <div className="hdr-ctrl muted" style={{ fontWeight: 600, height: 40 }}>{fmt(now, compact ? 'EEE, d. MMM' : 'EEEE, d. MMMM yyyy')}</div>}
      </div>
      <div className="hdr-right">
        <button className="gear press always" onClick={openSearch} aria-label="Suche"><Search size={24} /></button>
        <WeatherChip />
        {view !== 'settings' && <FamilyBar />}
        <button className="gear press" onClick={() => go('settings')} aria-label="Einstellungen"><Gear size={26} /></button>
      </div>
    </header>
  );
}
