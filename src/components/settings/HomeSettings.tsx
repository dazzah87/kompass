// Einstellungen → Funktionen, Karte „HomeKit“ (nur, wenn „HomeKit“ an ist): Sonos und Home Connect verbinden oder trennen.
// Fehlen dem Kompass-Rechner die Zugangsdaten des Entwicklerzugangs, steht dort, wo es erklärt ist.
import { useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { HomeLinkStatus, HomeProvider } from '../../../shared/home';
import { connectUrl, homeApi } from '../../apiHome';
import { useApp } from '../../ctx';
import { useHomeStatus } from '../../hooks';
import { Card, SetRow } from './common';

const NAMES: Record<HomeProvider, [string, string]> = {
  sonos: ['Sonos', 'Räume steuern und Radio auf Sonos abspielen'],
  homeconnect: ['Home Connect', 'Restzeit von Waschmaschine und Trockner (Bosch, Siemens)'],
};

function Row({ p, s }: { p: HomeProvider; s: HomeLinkStatus | undefined }) {
  const qc = useQueryClient();
  const off = useMutation({ mutationFn: () => homeApi.disconnect(p), onSettled: () => qc.invalidateQueries({ queryKey: ['home'] }) });
  const [name, what] = NAMES[p];
  const hint = !s ? what : !s.configured ? 'Auf dem Kompass-Rechner noch nicht eingerichtet – Anleitung in docs/HOME.md' : s.connected ? (s.error ?? `Verbunden · ${what}`) : what;
  return (
    <SetRow title={name} hint={hint}>
      {s?.connected
        ? <button type="button" className="btn ghost sm" onClick={() => off.mutate()} disabled={off.isPending}>Trennen</button>
        : s?.configured ? <a className="btn sm" href={connectUrl(p)}>Verbinden</a> : <button type="button" className="btn sm" disabled>Verbinden</button>}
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
