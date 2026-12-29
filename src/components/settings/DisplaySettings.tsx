import type { ThemeName } from '../../../shared/types';
import { CAL_VIEWS } from '../../../shared/settings';
import { useApp } from '../../ctx';
import { useSaveSettings } from '../../hooks';
import { VIEW_LABEL } from '../../lib/date';
import { Card, HourRange, Seg, SetRow } from './common';
import { Reveal } from '../Reveal';
import { ScreenSettings } from './ScreenSettings';

// Vorschau aus den echten Farben (src/styles/theme/values.css): Leiste links, Blatt rechts
const THEMES: { id: ThemeName; label: string; bg: string }[] = [
  { id: 'light', label: 'Hell', bg: 'linear-gradient(90deg,#17414a 24%,#fbfcfb 24%)' },
  { id: 'dark', label: 'Dunkel', bg: 'linear-gradient(90deg,#17414a 24%,#13232a 24%)' },
  { id: 'auto', label: 'Auto', bg: 'linear-gradient(135deg,#fbfcfb 50%,#13232a 50%)' },
];

/** Reiter „Anzeige“: nach Thema geordnet (Design, Navigation, Startseite, Kalender, Nachts, Bildschirm). Design und Startansicht gelten für
 *  alle Geräte (eine Einstellung, kein „dieses Gerät / Familie“ mehr – Wunsch des Nutzers, 18.12.2026); Navigation,
 *  Größe und Wochenbeginn bleiben je Gerät. */
export function DisplaySettings() {
  const { settings, prefs, setPrefs, canManage, compact } = useApp();
  const save = useSaveSettings();
  return (
    <>
      <Card title="Design" hint="Gilt für alle Geräte. Auto ist tagsüber hell und abends dunkel.">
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
        <Reveal open={canManage && settings.theme === 'auto'}>
          <SetRow title="Dunkles Design">
            <HourRange
              label="Dunkles Design"
              from={settings.autoDark.from}
              to={settings.autoDark.to}
              onFrom={(v) => save.mutate({ autoDark: { from: v } })}
              onTo={(v) => save.mutate({ autoDark: { to: v } })}
            />
          </SetRow>
        </Reveal>
      </Card>
      {/* am iPhone liegt die Leiste unten und behält ihre Namen */}
      {!compact && (
        <Card title="Navigation">
          <SetRow title="Leiste links" hint={prefs.nav === 'compact' ? 'Nur Symbole, mehr Platz für den Inhalt' : 'Symbole mit Namen'}>
            <Seg
              label="Leiste links"
              value={prefs.nav}
              onChange={(nav) => setPrefs({ nav })}
              options={[
                ['normal', 'Normal'],
                ['compact', 'Kompakt'],
              ]}
            />
          </SetRow>
        </Card>
      )}
      <Card title="Startseite">
        <SetRow title="Darstellung" hint="Kompakt zeigt je Bereich nur eine Zeile">
          <Seg
            label="Darstellung"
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
              label="Startansicht"
              value={settings.calendar.defaultView}
              onChange={(v) => save.mutate({ calendar: { defaultView: v } })}
              options={CAL_VIEWS.map((v) => [v, VIEW_LABEL[v]])}
            />
          </SetRow>
        )}
        <SetRow title="Woche beginnt" hint={prefs.weekFrom === 'today' ? 'Heute steht ganz links' : 'Von Montag bis Sonntag'}>
          <Seg
            label="Woche beginnt"
            value={prefs.weekFrom}
            onChange={(weekFrom) => setPrefs({ weekFrom })}
            options={[
              ['monday', 'Montag'],
              ['today', 'Heute'],
            ]}
          />
        </SetRow>
        <SetRow title="Größe im Kalender" hint="So hoch ist eine Stunde in Tag und Woche">
          <Seg
            label="Größe im Kalender"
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
