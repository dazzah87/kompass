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

/** Reiter „Anzeige“: nach Thema geordnet (Design, Startseite, Kalender, Nachts, Bildschirm). Design und Startansicht gelten für
 *  alle Geräte (eine Einstellung, kein „dieses Gerät / Familie“ mehr – Wunsch des Nutzers, 18.12.2026); Größe und
 *  Wochenbeginn bleiben je Gerät. */
export function DisplaySettings() {
  const { settings, prefs, setPrefs, canManage } = useApp();
  const save = useSaveSettings();
  return (
    <>
      <Card title="Design" hint="Gilt für alle Geräte. „Auto“: nachts dunkel, tagsüber hell.">
        <div className="tiles themes" role="radiogroup" aria-label="Design">
          {THEMES.map((t) => (
            <button
              key={t.id}
              role="radio"
              aria-checked={settings.theme === t.id}
              className={`tile press${settings.theme === t.id ? ' on' : ''}`}
              onClick={() => save.mutate({ theme: t.id })}
            >
              <i style={{ background: t.bg }} />
              {t.label}
            </button>
          ))}
        </div>
        {canManage && settings.theme === 'auto' && (
          <SetRow title="Auto: dunkel" hint="Nachts dunkel, tagsüber hell">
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
        {canManage && (
          <SetRow title="Startansicht" family>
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
