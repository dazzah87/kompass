// Einstellungen → Funktionen, Karte „HomeKit“ (nur, wenn „HomeKit“ an ist): Sonos und Home Connect verbinden oder trennen.
// Fehlen dem Kompass-Rechner die Zugangsdaten des Entwicklerzugangs, führt „Anleitung“ zur Einrichtung (statt eines grauen Knopfs).
import { useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { REPO_URL } from '../../../shared/app';
import type { HomeLinkStatus, HomeProvider } from '../../../shared/home';
import { connectUrl, homeApi } from '../../apiHome';
import { useApp } from '../../ctx';
import { useHomeStatus } from '../../hooks';
import { Card, SetRow } from './common';

/** Abschnitt der Anleitung (Sprungmarken wie GitHub sie aus den Überschriften in docs/HOME.md bildet) */
const GUIDE: Record<HomeProvider, string> = { sonos: 'sonos', homeconnect: 'home-connect-bosch-siemens' };
const NAMES: Record<HomeProvider, [string, string]> = {
  sonos: ['Sonos', 'Räume steuern und Radio auf Sonos abspielen'],
  homeconnect: ['Home Connect', 'Restzeit von Waschmaschine und Trockner (Bosch, Siemens)'],
};

function Row({ p, s }: { p: HomeProvider; s: HomeLinkStatus | undefined }) {
  const qc = useQueryClient();
  const off = useMutation({ mutationFn: () => homeApi.disconnect(p), onSettled: () => qc.invalidateQueries({ queryKey: ['home'] }) });
  const [name, what] = NAMES[p];
  const hint = !s ? what : !s.configured ? 'Noch nicht eingerichtet – einmalig Zugang beim Anbieter anlegen' : s.connected ? (s.error ?? `Verbunden · ${what}`) : what;
  return (
    <SetRow title={name} hint={hint}>
      {!s ? null
        : s.connected ? <button type="button" className="btn ghost sm" onClick={() => off.mutate()} disabled={off.isPending}>Trennen</button>
        : s.configured ? <a className="btn sm" href={connectUrl(p)}>Verbinden</a>
        : <a className="btn ghost sm" href={`${REPO_URL}/blob/main/docs/HOME.md#${GUIDE[p]}`} target="_blank" rel="noopener noreferrer" aria-label={`Anleitung ${name}`}>Anleitung <ExternalLink size={16} /></a>}
    </SetRow>
  );
}

export function HomeSettings() {
  const { canManage } = useApp();
  const st = useHomeStatus();
  useEffect(() => { // Direktlink aus „Home“ (#/settings?tab=features&card=home): Karte zeigen
    if (!/[?&]card=home\b/.test(location.hash)) return;
    document.getElementById('home-settings')?.scrollIntoView({ block: 'start' });
    history.replaceState(null, '', '#/settings');
  }, []);
  if (!canManage) return null;
  return (
    <Card id="home-settings" title="HomeKit" hint="Musik und Hausgeräte für alle im Bereich „HomeKit“. Das Radio auf diesem Gerät braucht keine Verbindung.">
      <Row p="sonos" s={st.data?.sonos} />
      <Row p="homeconnect" s={st.data?.homeConnect} />
    </Card>
  );
}
