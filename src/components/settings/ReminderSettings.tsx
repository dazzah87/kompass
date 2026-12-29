// Einstellungen → Konto: Erinnerungen auf diesem Geraet ein-/ausschalten, Vorlauf, welche Termine, Testnachricht.
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellOff, Send } from 'lucide-react';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { fmt } from '../../lib/date';
import { currentEnv, disablePush, enablePush, pushSupport, syncDevice } from '../../lib/push';
import { leadLabel, REMINDER_LEADS } from '../../../shared/reminders';
import type { ReminderPrefs } from '../../../shared/types';
import { Switch } from '../ui';
import { Card, Seg, SetRow } from './common';
import { errMsg } from '../../lib/mutationErrors';
import { useUndo } from '../../useUndo';

const HINTS = {
  install: (
    <>
      Auf dem iPhone kommen Erinnerungen nur in der Kompass-App: In Safari <b>Teilen → Zum Home-Bildschirm</b>, dann Kompass von dort öffnen
      und hier einschalten.
    </>
  ),
  insecure: (
    <>
      Erinnerungen brauchen eine sichere Verbindung (Adresse mit <b>https://</b>), z. B. über Tailscale – siehe Anleitung „Einrichtung“.
    </>
  ),
  unsupported: <>Dieser Browser kann keine Erinnerungen empfangen.</>,
  denied: (
    <>
      Mitteilungen sind für Kompass ausgeschaltet. Auf dem iPhone: <b>Einstellungen → Mitteilungen → Kompass</b> erlauben.
    </>
  ),
};

export function ReminderSettings() {
  const { me } = useApp();
  const qc = useQueryClient();
  const support = pushSupport(currentEnv());
  const [here, setHere] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const devices = useQuery({ queryKey: ['push-devices'], queryFn: api.pushDevices });
  const refresh = () => qc.invalidateQueries({ queryKey: ['push-devices'] });
  // Mit der Server-Liste abgleichen: anderswo entfernt ⇒ hier nicht mehr „Eingeschaltet“ anzeigen
  useEffect(() => {
    if (devices.data) void syncDevice(devices.data.map((d) => d.id)).then(setHere);
  }, [devices.data]);

  const toggle = useMutation({
    meta: { errorShown: true },
    mutationFn: () => (here ? disablePush().then(() => null) : enablePush()),
    onSuccess: (id) => {
      setHere(id);
      setMsg(id ? { ok: true, text: 'Eingeschaltet. Tippe auf „Test senden“, um es auszuprobieren.' } : null);
      void refresh();
    },
    onError: (e) => setMsg({ ok: false, text: e instanceof Error && !('status' in e) ? e.message : errMsg(e) }),
  });
  const test = useMutation({
    meta: { errorShown: true },
    mutationFn: api.testPush,
    onSuccess: (r) =>
      setMsg(
        r.sent
          ? { ok: true, text: `Testnachricht an ${r.sent} ${r.sent === 1 ? 'Gerät' : 'Geräte'} geschickt.` }
          : { ok: false, text: 'Kein Gerät erreicht – bitte später erneut versuchen.' },
      ),
    onError: (e) => setMsg({ ok: false, text: errMsg(e) }),
  });
  const prefs = useMutation({
    mutationFn: (p: ReminderPrefs) => api.saveReminders(p),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['auth'] }),
  });
  const undo = useUndo();
  const remove = (id: string, text: string) => undo.later(`push:${id}`, text, () => api.removePushDevice(id).then(refresh));
  const r = me.reminders;
  const list = (devices.data ?? []).filter((d) => !undo.hidden(`push:${d.id}`));

  return (
    <Card title="Erinnerungen" hint="Kurz vor Terminen eine Mitteilung aufs Handy – auch wenn Kompass geschlossen ist.">
      {support !== 'ok' && !here ? (
        <div className="note" data-testid="push-hint">
          {HINTS[support]}
        </div>
      ) : (
        <SetRow title="Auf diesem Gerät" hint={here ? 'Eingeschaltet' : 'Ausgeschaltet'}>
          <button className={`btn ${here ? 'ghost' : ''}`} onClick={() => toggle.mutate()} disabled={toggle.isPending}>
            {here ? (
              <>
                <BellOff size={20} /> Ausschalten
              </>
            ) : (
              <>
                <Bell size={20} /> Einschalten
              </>
            )}
          </button>
        </SetRow>
      )}
      <SetRow title="Wann" hint="Vor Terminen mit Uhrzeit – einzelne Termine: unter „Mehr“ im Termin">
        <select
          className="inline-input"
          aria-label="Vorlauf"
          value={r.lead}
          onChange={(e) => prefs.mutate({ ...r, lead: Number(e.target.value) })}
        >
          {REMINDER_LEADS.map((l) => (
            <option key={l} value={l}>
              {leadLabel(l)}
            </option>
          ))}
        </select>
      </SetRow>
      <SetRow title="Für wen" hint={r.scope === 'mine' ? 'Meine, die der Kinder und der ganzen Familie' : 'Alle Termine und Aufgaben'}>
        <Seg
          value={r.scope}
          options={[
            ['mine', 'Meine'],
            ['all', 'Alle'],
          ]}
          onChange={(scope) => prefs.mutate({ ...r, scope })}
        />
      </SetRow>
      <SetRow title="Wochenvorschau" hint={r.weekly ? `Sonntags ${r.weeklyAt} Uhr` : 'Was die Woche ansteht – aus'}>
        <span className="row u-gap-5 u-nowrap">
          {r.weekly && (
            <input
              type="time"
              step={900}
              className="inline-input"
              value={r.weeklyAt}
              aria-label="Wochenvorschau um"
              onChange={(e) => /^\d\d:\d\d$/.test(e.target.value) && prefs.mutate({ ...r, weeklyAt: e.target.value })}
            />
          )}
          <Switch on={r.weekly} onChange={(weekly) => prefs.mutate({ ...r, weekly })} label="Wochenvorschau" />
        </span>
      </SetRow>
      <SetRow
        title="Dienstreisen"
        hint={r.trips ? 'Am Vorabend um 18 Uhr, wenn der andere Elternteil verreist' : 'Hinweis am Vorabend einer Dienstreise – aus'}
      >
        <Switch on={r.trips} onChange={(trips) => prefs.mutate({ ...r, trips })} label="Dienstreisen" />
      </SetRow>
      {msg && (
        <div className={`note ${msg.ok ? 'ok' : 'err'}`} role="status">
          {msg.text}
        </div>
      )}
      {list.length > 0 && (
        <>
          <div className="sep">Geräte mit Erinnerungen</div>
          {list.map((d) => (
            <div className="list-item" key={d.id}>
              <div className="grow">
                <b>
                  {d.device}
                  {d.id === here && <span className="muted"> · dieses Gerät</span>}
                </b>
                <span className={`hint${d.failedSince ? ' err' : ''}`}>
                  {d.failedSince
                    ? `Nicht zugestellt seit ${fmt(new Date(d.failedSince), 'd. MMM, HH:mm')} – ${d.id === here ? 'oben aus- und wieder einschalten' : 'am Gerät selbst aus- und wieder einschalten'}`
                    : d.lastOkAt
                      ? `Zuletzt zugestellt ${fmt(new Date(d.lastOkAt), 'd. MMM, HH:mm')}`
                      : `Seit ${fmt(new Date(d.createdAt), 'd. MMM')}`}
                </span>
              </div>
              {d.id !== here && (
                <button className="btn ghost sm" onClick={() => remove(d.id, `${d.device} bekommt keine Erinnerungen mehr`)}>
                  Entfernen
                </button>
              )}
            </div>
          ))}
          <button className="btn ghost u-mt-4" onClick={() => test.mutate()} disabled={test.isPending}>
            <Send size={20} /> Test senden
          </button>
        </>
      )}
    </Card>
  );
}
