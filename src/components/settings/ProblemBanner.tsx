// Oben in den Einstellungen: was im Hintergrund nicht klappt, mit dem passenden Knopf (neu verbinden / ansehen).
import { AlertTriangle, LogIn } from 'lucide-react';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { useProblems } from '../../hooks';

export function ProblemBanner({ onLook }: { onLook: () => void }) {
  const { canManage } = useApp();
  const problems = useProblems(canManage);
  if (!problems.length) return null;
  return (
    <div className="card problems" role="status" data-testid="problems">
      {problems.map((p) => (
        <div key={p.id} className="problem">
          <AlertTriangle size={18} className="clash-ico" />
          <div className="grow"><b>{p.title}</b><span className="hint">{p.detail}</span></div>
          {p.action === 'reconnect' && p.provider
            ? <a className="btn sm" href={api.connectUrl(p.provider, p.memberId ?? null)}><LogIn size={15} /> Neu verbinden</a>
            : <button className="btn ghost sm" onClick={onLook}>Ansehen</button>}
        </div>
      ))}
    </div>
  );
}
