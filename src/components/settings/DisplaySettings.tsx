import { useEffect, useState } from 'react';
import type { ThemeName } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useSaveSettings } from '../../hooks';
import { VIEW_LABEL } from '../../lib/date';
import { fullscreenSupported, isAwake, isFullscreen, isStandalone, toggleFullscreen } from '../../lib/system';
import { Switch } from '../ui';
import { Card, HourRange, Seg, SetRow } from './common';

const THEMES: { id: ThemeName; label: string; bg: string }[] = [
  { id: 'light', label: 'Hell', bg: '#ffffff' },
  { id: 'dark', label: 'Dunkel', bg: '#181b22' },
  { id: 'wood', label: 'Holz', bg: 'linear-gradient(135deg,#8d5d36,#5f3b20)' },
  { id: 'auto', label: 'Auto', bg: 'linear-gradient(90deg,#fff 50%,#181b22 50%)' },
];
const THEME_LABEL = Object.fromEntries(THEMES.map((t) => [t.id, t.label])) as Record<ThemeName, string>;

/** Vollbild an/aus – folgt auch dem Verlassen per Wischgeste/Esc */
function useFullscreen(): [boolean, () => void] {
  const [on, setOn] = useState(isFullscreen);
  useEffect(() => {
    const f = () => setOn(isFullscreen());
    document.addEventListener('fullscreenchange', f);
    document.addEventListener('webkitfullscreenchange', f);
    return () => { document.removeEventListener('fullscreenchange', f); document.removeEventListener('webkitfullscreenchange', f); };
  }, []);
  return [on, () => void toggleFullscreen()];
}

/** Die "einfachen" Einstellungen – gross und touch-freundlich, wie auf dem Wand-Display gewohnt.
 *  `advanced`: Allgemein ist sichtbar ⇒ die Schnell-Einstellungen (Doppel von dort) entfallen. */
export function DisplaySettings({ advanced = false }: { advanced?: boolean }) {
  const { settings, prefs, setPrefs, canManage } = useApp();
  const save = useSaveSettings();
  const [fs, toggleFs] = useFullscreen();
  return (
    <>
      <Card title="Design der Familie" hint="Gilt für alle Geräte, die unten „Familie“ eingestellt haben.">
        <div className="tiles">
          {THEMES.map((t) => (
            <button key={t.id} className={`tile press${settings.theme === t.id ? ' on' : ''}`} aria-pressed={settings.theme === t.id} onClick={() => save.mutate({ theme: t.id })}>
              <i style={{ background: t.bg }} />{t.label}
            </button>
          ))}
        </div>
        {canManage && (
          <SetRow title="Auto: dunkel" hint="nachts dunkel, tagsüber hell">
            <HourRange label="Dunkel" from={settings.autoDark.from} to={settings.autoDark.to}
              onFrom={(v) => save.mutate({ autoDark: { from: v } })} onTo={(v) => save.mutate({ autoDark: { to: v } })} />
          </SetRow>
        )}
      </Card>
      <Card title="Nur dieses Gerät">
        <SetRow title="Design" hint={`Familie: ${THEME_LABEL[settings.theme]}`}>
          <Seg value={prefs.theme} onChange={(theme) => setPrefs({ theme })}
            options={[['family', 'Familie'], ['light', 'Hell'], ['dark', 'Dunkel'], ['wood', 'Holz'], ['auto', 'Auto']]} />
        </SetRow>
        <SetRow title="Startansicht" hint={`Familie: ${VIEW_LABEL[settings.calendar.defaultView]}`}>
          <Seg value={prefs.view} onChange={(view) => setPrefs({ view })}
            options={[['family', 'Familie'], ['day', 'Tag'], ['week', 'Woche'], ['2week', '2 Wochen'], ['month', 'Monat']]} />
        </SetRow>
        <SetRow title="Größe im Kalender" hint="Höhe einer Stunde">
          <Seg value={prefs.density} onChange={(density) => setPrefs({ density })} options={[['compact', 'Kompakt'], ['normal', 'Normal'], ['large', 'Groß']]} />
        </SetRow>
        <SetRow title="Bildschirm wachhalten" hint={!prefs.awake ? 'Aus – das Gerät sperrt sich wie gewohnt' : isAwake() ? 'An' : 'Braucht https:// – sonst am iPad: Anzeige & Helligkeit → Automatische Sperre → Nie'}>
          <Switch on={prefs.awake} onChange={(awake) => setPrefs({ awake })} label="Bildschirm wachhalten" />
        </SetRow>
        <SetRow title="Ruhemodus nachts" hint={`große gedimmte Uhr + nächster Termin, ${settings.display.quiet.from}–${settings.display.quiet.to} Uhr · Auto = nur am Wand-Display`}>
          <Seg value={prefs.quiet} onChange={(quiet) => setPrefs({ quiet })} options={[['auto', 'Auto'], ['on', 'An'], ['off', 'Aus']]} />
        </SetRow>
        {canManage && (
          <SetRow title="Ruhemodus-Zeit" hint="gilt für alle Geräte">
            <HourRange label="Ruhemodus" from={settings.display.quiet.from} to={settings.display.quiet.to}
              onFrom={(v) => save.mutate({ display: { quiet: { ...settings.display.quiet, from: v } } })} onTo={(v) => save.mutate({ display: { quiet: { ...settings.display.quiet, to: v } } })} />
          </SetRow>
        )}
        {fullscreenSupported() && !isStandalone() && (
          <SetRow title="Vollbild" hint="ohne Browser-Leisten"><Switch on={fs} onChange={toggleFs} label="Vollbild" /></SetRow>
        )}
        <p className="hint" style={{ marginBottom: 0 }}>Kiosk-Modus: Safari → Teilen → „Zum Home-Bildschirm“, dann von dort starten. Mit „Geführter Zugriff“ bleibt das iPad in der App.</p>
      </Card>
      {canManage && !advanced && (
        <Card title="Für die ganze Familie">
          <SetRow title="Uhr mit Sekunden"><Switch on={settings.display.showSeconds} onChange={(v) => save.mutate({ display: { showSeconds: v } })} label="Uhr mit Sekunden" /></SetRow>
          <SetRow title="Essensplaner" hint="Wochenplan fürs Essen, mit Einkaufsliste">
            <Switch on={settings.features.mealPlanner} onChange={(v) => save.mutate({ features: { mealPlanner: v } })} label="Essensplaner" />
          </SetRow>
        </Card>
      )}
    </>
  );
}
