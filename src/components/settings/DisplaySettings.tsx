import type { ThemeName } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useSaveSettings } from '../../hooks';
import { VIEW_LABEL } from '../../lib/date';
import { fullscreenSupported, isAwake, isFullscreen, isStandalone, toggleFullscreen } from '../../lib/system';
import { Card, Seg, SetRow } from './common';

const THEMES: { id: ThemeName; label: string; bg: string }[] = [
  { id: 'light', label: 'Hell', bg: '#ffffff' },
  { id: 'dark', label: 'Dunkel', bg: '#181b22' },
  { id: 'wood', label: 'Holz', bg: 'linear-gradient(135deg,#8d5d36,#5f3b20)' },
  { id: 'auto', label: 'Auto', bg: 'linear-gradient(90deg,#fff 50%,#181b22 50%)' },
];

/** Die "einfachen" Einstellungen – gross und touch-freundlich, wie auf dem Wand-Display gewohnt. */
export function DisplaySettings() {
  const { settings, prefs, setPrefs, canManage } = useApp();
  const save = useSaveSettings();
  return (
    <>
      <Card title="Design der Familie" hint={`Gilt für alle Geräte, die „wie Familie“ eingestellt sind. Auto: dunkel von ${settings.autoDark.from} bis ${settings.autoDark.to} Uhr.`}>
        <div className="tiles">
          {THEMES.map((t) => (
            <button key={t.id} className={`tile press${settings.theme === t.id ? ' on' : ''}`} onClick={() => save.mutate({ theme: t.id })}>
              <i style={{ background: t.bg }} />{t.label}
            </button>
          ))}
        </div>
      </Card>
      <Card title="Nur dieses Gerät">
        <SetRow title="Design" hint="z. B. iPhone dunkel, iPad hell">
          <Seg value={prefs.theme} onChange={(theme) => setPrefs({ theme })}
            options={[['family', 'Wie Familie'], ['light', 'Hell'], ['dark', 'Dunkel'], ['wood', 'Holz'], ['auto', 'Auto']]} />
        </SetRow>
        <SetRow title="Startansicht" hint={`Familie: ${VIEW_LABEL[settings.calendar.defaultView]}`}>
          <Seg value={prefs.view} onChange={(view) => setPrefs({ view })}
            options={[['family', 'Wie Familie'], ['day', 'Tag'], ['week', 'Woche'], ['2week', '2 Wochen'], ['month', 'Monat']]} />
        </SetRow>
        <SetRow title="Größe im Kalender" hint="Höhe einer Stunde im Zeitraster">
          <Seg value={prefs.density} onChange={(density) => setPrefs({ density })} options={[['compact', 'Kompakt'], ['normal', 'Normal'], ['large', 'Groß']]} />
        </SetRow>
        <SetRow title="Bildschirm wachhalten" hint={!prefs.awake ? 'Aus – das Gerät sperrt sich wie gewohnt' : isAwake() ? 'Aktiv' : 'Braucht https:// – sonst am iPad: Anzeige & Helligkeit → Automatische Sperre → Nie'}>
          <Seg value={prefs.awake ? 'on' : 'off'} onChange={(v) => setPrefs({ awake: v === 'on' })} options={[['on', 'An'], ['off', 'Aus']]} />
        </SetRow>
        {fullscreenSupported() && !isStandalone() && (
          <SetRow title="Vollbild" hint={isFullscreen() ? 'An' : 'Aus'}><button className="btn ghost sm" onClick={() => void toggleFullscreen()}>Umschalten</button></SetRow>
        )}
        <p className="hint" style={{ marginBottom: 0 }}>Kiosk-Modus: Safari → Teilen → „Zum Home-Bildschirm“, dann von dort starten. Mit „Geführter Zugriff“ bleibt das iPad in der App.</p>
      </Card>
      {canManage && (
        <Card title="Schnell-Einstellungen">
          <SetRow title="Sekunden anzeigen"><Seg value={settings.display.showSeconds ? 1 : 0} onChange={(v) => save.mutate({ display: { showSeconds: v === 1 } })} options={[[0, 'Aus'], [1, 'An']]} /></SetRow>
          <SetRow title="Essensplaner" hint="Vorbereitet, standardmäßig aus">
            <Seg value={settings.features.mealPlanner ? 1 : 0} onChange={(v) => save.mutate({ features: { mealPlanner: v === 1 } })} options={[[0, 'Aus'], [1, 'An']]} />
          </SetRow>
        </Card>
      )}
    </>
  );
}
