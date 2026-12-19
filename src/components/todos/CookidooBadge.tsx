// Schild „Cookidoo-Sync“ neben „x offen“ über der Einkaufsliste: zeigt allen (auch dem Wand-iPad), dass die Liste mit
// Cookidoo abgleicht. Nur Zustand, kein Konto, kein Fehlertext (GET /cookidoo/badge); beheben können Eltern unter Funktionen.
import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { cookidooApi } from '../../apiCookidoo';

const MIN = 60_000;

export function CookidooBadge() {
  // Verbinden/Trennen kommt über die Live-Verbindung (Thema „todos“), ein Ausfall nach spätestens 5 Min.
  const q = useQuery({ queryKey: ['cookidoo', 'badge'], queryFn: cookidooApi.badge, refetchInterval: 5 * MIN });
  const state = q.data?.state ?? 'off';
  if (state === 'off') return null;
  const paused = state === 'paused';
  return (
    <span
      className={`ck-badge${paused ? ' paused' : ''}`}
      data-testid="cookidoo-badge"
      title={
        paused ? 'Abgleich mit Cookidoo unterbrochen – Eltern: Einstellungen → Funktionen' : 'Gleicht mit der Cookidoo-Einkaufsliste ab'
      }
    >
      <RefreshCw size={14} strokeWidth={2.5} aria-hidden="true" />
      {paused ? 'Cookidoo-Sync unterbrochen' : 'Cookidoo-Sync'}
    </span>
  );
}
