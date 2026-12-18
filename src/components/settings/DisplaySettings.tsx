import { Users } from 'lucide-react';
import type { ThemeName } from '../../../shared/types';
import { CAL_VIEWS } from '../../../shared/settings';
import { useApp } from '../../ctx';
import { useSaveSettings } from '../../hooks';
import { VIEW_LABEL } from '../../lib/date';
import { Card, HourRange, Seg, SetRow } from './common';
import { ScreenSettings } from './ScreenSettings';

// Vorschau aus den echten Farben (src/styles/theme.css): Leiste links, Blatt rechts
const THEMES: { id: ThemeName; label: string; bg: string }[] = [
  { id: 'light', label: 'Hell', bg: 'linear-gradient(90deg,#17414a 24%,#fbfcfb 24%)' },
  { id: 'dark', label: 'Dunkel', bg: 'linear-gradient(90deg,#17414a 24%,#13232a 24%)' },
  { id: 'auto', label: 'Auto', bg: 'linear-gradient(135deg,#fbfcfb 50%,#13232a 50%)' },
];
const THEME_BG = Object.fromEntries(THEMES.map((t) => [t.id, t.bg])) as Record<ThemeName, string>;
const THEME_LABEL = Object.fromEntries(THEMES.map((t) => [t.id, t.label])) as Record<ThemeName, string>;

/** Reiter „Anzeige“: nach Thema geordnet (Design, Kalender, Nachts, Bildschirm). In jeder Karte zuerst, was
 *  dieses Geraet betrifft; darunter fuer Eltern die Vorgabe der Familie (Schild „Alle Geraete“). „Familie“ am
 *  Geraet heisst: die Vorgabe der Familie uebernehmen. */
export function DisplaySettings() {
  const { settings, prefs, setPrefs, canManage } = useApp();
  const save = useSaveSettings();
  const usesAuto = settings.theme === 'auto' || prefs.theme === 'auto';
  const tiles: { id: 'family' | ThemeName; label: string; bg: string }[] = [
    { id: 'family', label: 'Familie', bg: THEME_BG[settings.theme] },
    ...THEMES,
  ];
  return (
    <>
      <Card title="Design" hint={`Für dieses Gerät. „Familie“ übernimmt das Design der Familie (${THEME_LABEL[settings.theme]}).`}>
        <div className="tiles themes" role="radiogroup" aria-label="Design auf diesem Gerät">
          {tiles.map((t) => (
            <button
              key={t.id}
              role="radio"
              aria-checked={prefs.theme === t.id}
              className={`tile press${prefs.theme === t.id ? ' on' : ''}`}
              onClick={() => setPrefs({ theme: t.id })}
            >
              <i style={{ background: t.bg }}>{t.id === 'family' && <Users size={20} aria-hidden />}</i>
              {t.label}
            </button>
          ))}
        </div>
        {canManage && (
          <SetRow title="Design der Familie" family hint="Für alle Geräte, die „Familie“ gewählt haben">
            <Seg value={settings.theme} onChange={(theme) => save.mutate({ theme })} options={THEMES.map((t) => [t.id, t.label])} />
          </SetRow>
        )}
        {canManage && usesAuto && (
          <SetRow title="Auto: dunkel" family hint="Nachts dunkel, tagsüber hell">
            <HourRange
              label="Dunkel"
              from={settings.autoDark.from}
              to={settings.autoDark.to}
              onFrom={(v) => save.mutate({ autoDark: { from: v } })}
              onTo={(v) => save.mutate({ autoDark: { to: v } })}
            />
          </SetRow>
        )}
      </Card>
      <Card title="Startseite">
        <SetRow title="Darstellung" hint="Normal: Kacheln mit Inhalt · Kompakt: je Bereich eine Zeile, „Heute“ kürzer">
          <Seg
            value={prefs.start}
            onChange={(start) => setPrefs({ start })}
            options={[
              ['normal', 'Normal'],
              ['compact', 'Kompakt'],
            ]}
          />
        </SetRow>
      </Card>
      <Card title="Kalender">
        <SetRow title="Startansicht" hint={`„Familie“ = ${VIEW_LABEL[settings.calendar.defaultView]}`}>
          <Seg
            value={prefs.view}
            onChange={(view) => setPrefs({ view })}
            options={[
              ['family', 'Familie'],
              ['day', 'Tag'],
              ['week', 'Woche'],
              ['2week', '2 Wochen'],
              ['month', 'Monat'],
            ]}
          />
        </SetRow>
        {canManage && (
          <SetRow title="Startansicht der Familie" family hint="Für alle Geräte, die „Familie“ gewählt haben">
            <Seg
              value={settings.calendar.defaultView}
              onChange={(v) => save.mutate({ calendar: { defaultView: v } })}
              options={CAL_VIEWS.map((v) => [v, VIEW_LABEL[v]])}
            />
          </SetRow>
        )}
        <SetRow title="Woche beginnt" hint="Für Woche und 2 Wochen · „Heute“ zeigt immer die nächsten Tage (Wand-iPad)">
          <Seg
            value={prefs.weekFrom}
            onChange={(weekFrom) => setPrefs({ weekFrom })}
            options={[
              ['monday', 'Montag'],
              ['today', 'Heute'],
            ]}
          />
        </SetRow>
        <SetRow title="Größe im Kalender" hint="Höhe einer Stunde">
          <Seg
            value={prefs.density}
            onChange={(density) => setPrefs({ density })}
            options={[
              ['compact', 'Kompakt'],
              ['normal', 'Normal'],
              ['large', 'Groß'],
            ]}
          />
        </SetRow>
      </Card>
      <ScreenSettings />
    </>
  );
}
