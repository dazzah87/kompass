// Einstellungen → Verwaltung → Zustand: läuft alles? Server-Stand, Sicherungen und die Version je Gerät auf einen Blick.
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, CircleCheck, CircleHelp, TriangleAlert } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { backupProblem } from '../../../shared/problems';
import { api } from '../../api';
import { useBackupStatus } from '../../hooks';
import { fmt } from '../../lib/date';
import { JOB_TITLES, jobState } from '../../../shared/jobs';
import {
  appText,
  deviceExtras,
  deviceLabel,
  deviceState,
  groupState,
  localBackupStale,
  usageText,
  type DeviceState,
} from '../../lib/systemStatus';
import { AREA_TITLE } from '../../lib/hiddenAreas';
import { DB_WARN_BYTES, partsText, sizeText } from '../../../shared/storage';
import { dayKey } from '../../lib/fmt';
import { versionLabel } from '../../lib/version';
import { Reveal } from '../Reveal';
import { Card } from './common';

const when = (iso: string) => fmt(new Date(iso), 'EEEE, d. MMMM, HH:mm') + ' Uhr';

interface Item {
  key: string;
  state: DeviceState;
  title: ReactNode;
  detail: ReactNode;
  testId?: string;
}

const StateIcon = ({ state }: { state: DeviceState }) => {
  const Icon = state === 'ok' ? CircleCheck : state === 'old' ? TriangleAlert : CircleHelp;
  return <Icon size={20} aria-label={state === 'ok' ? 'in Ordnung' : state === 'old' ? 'Achtung' : 'unbekannt'} />;
};

function Row({ state, title, detail, testId }: Item) {
  return (
    <div className={`list-item status-row ${state}`} data-testid={testId}>
      <StateIcon state={state} />
      <div className="grow">
        <b>{title}</b>
        <span className="hint">{detail}</span>
      </div>
    </div>
  );
}

/** Gruppe: erst das Urteil, Antippen zeigt die Zeilen. Klappt etwas nicht, ist sie von selbst offen. */
function Group({ title, items }: { title: string; items: Item[] }) {
  const { state, text } = groupState(items.map((i) => i.state));
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = chosen ?? state === 'old';
  if (!items.length) return null;
  return (
    <div className="status-group">
      <button className={`list-item status-row status-head ${state}`} aria-expanded={open} onClick={() => setChosen(!open)}>
        <StateIcon state={state} />
        <span className="grow">
          <b>{title}</b>
          <span className="hint">{text}</span>
        </span>
        <ChevronDown size={20} className={open ? 'fold-ico open' : 'fold-ico'} aria-hidden />
      </button>
      <Reveal open={open}>
        <div className="status-items">
          {items.map((i) => (
            <Row {...i} key={i.key} />
          ))}
        </div>
      </Reveal>
    </div>
  );
}

export function StatusSettings() {
  const status = useQuery({ queryKey: ['admin', 'status'], queryFn: api.systemStatus, refetchInterval: 5 * 60_000 });
  const health = useQuery({ queryKey: ['health'], queryFn: api.health, staleTime: 60_000 });
  const server = health.data;
  const offsite = useBackupStatus().data;
  const offsiteProblem = backupProblem(offsite);
  const st = status.data;
  const local = st?.localBackupAt ?? null;

  const system: Item[] = [
    {
      key: 'server',
      state: server ? 'ok' : health.isError ? 'old' : 'unknown',
      title: 'Kompass-Rechner',
      detail: server
        ? `${versionLabel({ version: server.version, commit: server.commit ?? null, date: server.date ?? null })} · läuft seit ${when(server.startedAt)}`
        : health.isError
          ? 'Nicht erreichbar'
          : 'Wird geladen …',
    },
  ];
  if (st) {
    system.push(
      {
        key: 'local',
        state: localBackupStale(local) ? 'old' : 'ok',
        title: 'Tägliche Sicherung',
        testId: 'status-local',
        detail: local ? `Zuletzt: ${when(local)}` : 'Noch keine Sicherung',
      },
      {
        key: 'storage',
        state: st.storage.dbBytes > DB_WARN_BYTES ? 'old' : 'ok',
        title: 'Datenbank',
        testId: 'status-storage',
        detail: [
          sizeText(st.storage.dbBytes),
          partsText(st.storage.parts),
          `Sicherungen ${sizeText(st.storage.backupsBytes)}`,
          st.storage.tilesBytes ? `Kartenbilder ${sizeText(st.storage.tilesBytes)}` : '',
        ]
          .filter(Boolean)
          .join(' · '),
      },
    );
  }
  if (offsite)
    system.push({
      key: 'offsite',
      state: offsiteProblem ? 'old' : offsite.configured ? 'ok' : 'unknown',
      title: 'Sicherung am zweiten Ort',
      detail: offsiteProblem
        ? offsiteProblem.detail
        : offsite.configured && offsite.lastOkAt
          ? `Zuletzt: ${when(offsite.lastOkAt)}`
          : 'Nicht eingerichtet, Anleitung weiter unten',
    });
  for (const j of st?.jobs ?? [])
    system.push({
      key: j.key,
      state: jobState(j, Date.now()),
      title: JOB_TITLES[j.key],
      testId: 'status-job',
      detail: j.lastOkAt ? `Zuletzt geklappt: ${when(j.lastOkAt)}` : 'Seit dem Neustart noch nicht geklappt',
    });

  // nur, was an ist oder Kompass selbst ausgeblendet hat – von Hand Ausgeschaltetes interessiert hier nicht
  const usage = (st?.usage ?? [])
    .filter((u) => u.on || u.hiddenOn)
    .map((u): Item => {
      const { state, text } = usageText(u, dayKey(new Date()));
      return { key: u.feature, state, title: AREA_TITLE[u.feature], testId: 'status-usage', detail: text };
    });

  const devices = (st?.devices ?? []).map((d): Item => {
    const state = deviceState(d.app, server);
    return {
      key: d.id,
      state,
      testId: 'status-device',
      title: (
        <>
          {deviceLabel(d)} · {d.user}
          {d.current && <span className="muted"> · dieses Gerät</span>}
        </>
      ),
      detail: [appText(d.app, state), deviceExtras(d), `zuletzt aktiv ${fmt(new Date(d.lastSeenAt), 'd. MMM, HH:mm')}`]
        .filter(Boolean)
        .join(' · '),
    };
  });

  return (
    <Card title="Zustand" hint="Läuft alles? Antippen zeigt die Einzelheiten.">
      <Group title="Server und Sicherung" items={system} />
      <Group title="Nutzung der Bereiche" items={usage} />
      <Group title="Geräte" items={devices} />
      {status.isError && (
        <p className="note err" role="alert">
          Sicherung und Geräte ließen sich nicht laden. Kompass versucht es alle 5 Minuten wieder.
        </p>
      )}
    </Card>
  );
}
