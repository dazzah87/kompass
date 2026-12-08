// Oben in den Einstellungen: was im Hintergrund nicht klappt, mit dem passenden Knopf (neu verbinden / ansehen).
import { AlertTriangle, LogIn } from 'lucide-react';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { useProblems } from '../../hooks';

/** onLook(tab): passender Reiter (Kalender-Probleme → Kalender, Sicherung → Verwaltung) */
export function ProblemBanner({ onLook }: { onLook: (tab: 'calendar' | 'admin') => void }) {
  const { canManage, isAdmin } = useApp();
  const problems = useProblems(canManage, isAdmin);
  if (!problems.length) return null;
  return (
    <div className="card problems" role="status" data-testid="problems">
      {problems.map((p) => (
        <div key={p.id} className="problem">
          <AlertTriangle size={18} className="clash-ico" />
          <div className="grow"><b>{p.title}</b><span className="hint">{p.detail}</span></div>
          {p.action === 'reconnect' && p.provider
            ? <a className="btn sm" href={api.connectUrl(p.provider, p.memberId ?? null)}><LogIn size={15} /> Neu verbinden</a>
            : p.action !== 'sleep' && p.action !== 'info' && <button className="btn ghost sm" onClick={() => onLook(p.action === 'data' ? 'admin' : 'calendar')}>Ansehen</button>}
        </div>
      ))}
    </div>
  );
}
