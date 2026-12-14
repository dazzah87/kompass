// Einstellungen → Verwaltung → Zustand: läuft alles? Server-Stand, Sicherungen und die Version je Gerät auf einen Blick.
import { useQuery } from '@tanstack/react-query';
import { CircleCheck, CircleHelp, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { backupProblem } from '../../../shared/problems';
import { api } from '../../api';
import { useBackupStatus } from '../../hooks';
import { fmt } from '../../lib/date';
import { JOB_TITLES, jobState } from '../../../shared/jobs';
import { appText, deviceExtras, deviceLabel, deviceState, localBackupStale, type DeviceState } from '../../lib/systemStatus';
import { versionLabel } from '../../lib/version';
import { Card } from './common';

const when = (iso: string) => fmt(new Date(iso), 'EEEE, d. MMMM, HH:mm') + ' Uhr';

function Row({ state, title, detail, testId }: { state: DeviceState; title: ReactNode; detail: ReactNode; testId?: string }) {
  const Icon = state === 'ok' ? CircleCheck : state === 'old' ? TriangleAlert : CircleHelp;
  return (
    <div className={`list-item status-row ${state}`} data-testid={testId}>
      <Icon size={20} aria-label={state === 'ok' ? 'in Ordnung' : state === 'old' ? 'Achtung' : 'unbekannt'} />
      <div className="grow">
        <b>{title}</b>
        <span className="hint">{detail}</span>
      </div>
    </div>
  );
}

export function StatusSettings() {
  const status = useQuery({ queryKey: ['admin', 'status'], queryFn: api.systemStatus, refetchInterval: 5 * 60_000 });
  const health = useQuery({ queryKey: ['health'], queryFn: api.health, staleTime: 60_000 });
  const server = health.data;
  const offsite = useBackupStatus().data;
  const offsiteProblem = backupProblem(offsite);
  const local = status.data?.localBackupAt ?? null;
  const devices = status.data?.devices ?? [];
  return (
    <Card title="Zustand" hint="Läuft alles? Sicherungen, Hintergrundaufgaben und der Stand der App auf jedem angemeldeten Gerät.">
      <Row
        state={server ? 'ok' : health.isError ? 'old' : 'unknown'}
        title="Kompass-Rechner"
        detail={
          server
            ? `${versionLabel({ version: server.version, commit: server.commit ?? null, date: server.date ?? null })} · läuft seit ${when(server.startedAt)}`
            : health.isError
              ? 'Nicht erreichbar – Stand unbekannt'
              : 'Stand wird geladen …'
        }
      />
      {status.data && (
        <Row
          state={localBackupStale(local) ? 'old' : 'ok'}
          title="Tägliche Sicherung"
          testId="status-local"
          detail={local ? `Zuletzt: ${when(local)} · in data/backups` : 'Noch keine Sicherung in data/backups'}
        />
      )}
      {offsite && (
        <Row
          state={offsiteProblem ? 'old' : offsite.configured ? 'ok' : 'unknown'}
          title="Zweiter Ort"
          detail={
            offsiteProblem
              ? offsiteProblem.detail
              : offsite.configured && offsite.lastOkAt
                ? `Zuletzt: ${when(offsite.lastOkAt)}`
                : 'Nicht eingerichtet – Anleitung in der Karte unten'
          }
        />
      )}
      {status.data?.jobs.map((j) => (
        <Row
          key={j.key}
          state={jobState(j, Date.now())}
          title={JOB_TITLES[j.key]}
          testId="status-job"
          detail={j.lastOkAt ? `Zuletzt geklappt: ${when(j.lastOkAt)}` : 'Seit dem Neustart noch nicht geklappt'}
        />
      ))}
      <h3 className="status-sub">Geräte</h3>
      {status.isError && <p className="note err">Geräte ließen sich nicht laden.</p>}
      {devices.map((d) => {
        const state = deviceState(d.app, server);
        return (
          <Row
            key={d.id}
            state={state}
            testId="status-device"
            title={
              <>
                {deviceLabel(d)} · {d.user}
                {d.current && <span className="muted"> · dieses Gerät</span>}
              </>
            }
            detail={[appText(d.app, state), deviceExtras(d), `zuletzt aktiv ${fmt(new Date(d.lastSeenAt), 'd. MMM, HH:mm')}`]
              .filter(Boolean)
              .join(' · ')}
          />
        );
      })}
    </Card>
  );
}
