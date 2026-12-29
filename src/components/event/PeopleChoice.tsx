// „Für wen?“ bei Terminen aus Kalender-Links/Online-Kalendern in der Ansicht: Antippen speichert sofort, nur in Kompass.
// Bei Serien wählt man, ob es nur für diesen Termin oder für die ganze Serie gilt.
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import type { PeopleScope } from '../../../shared/eventPeople';
import type { CalendarEvent } from '../../../shared/types';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { FieldGroup, MultiMemberPicker } from '../ui';
import { Seg } from '../settings/common';
import { errMsg } from '../../lib/mutationErrors';

/** Nur für Termine mit Quelle (Link oder Konto) – nicht für Feiertage, Geburtstage, Beispieldaten */
export const choosable = (e: CalendarEvent) => e.origin === 'feed' || e.origin === 'remote';

export function PeopleChoice({ e }: { e: CalendarEvent }) {
  const { members, toast } = useApp();
  const qc = useQueryClient();
  const [value, setValue] = useState(e.memberIds);
  // Schnelles Tippen: Antworten können in anderer Reihenfolge ankommen. Zurückgesetzt wird nur bei der
  // letzten Anfrage, und zwar auf den zuletzt bestätigten Stand (nicht auf einen älteren Zwischenstand).
  const saved = useRef({ n: 0, ids: e.memberIds });
  const latest = useRef(0);
  const [scope, setScope] = useState<PeopleScope>(e.peopleScope ?? 'one');
  const change = (next: string[], to = scope) => {
    const n = ++latest.current;
    setValue(next);
    api
      .setRemotePeople(e.id, next, e.end, e.series, to)
      .then(() => {
        if (n > saved.current.n) saved.current = { n, ids: next };
        return qc.invalidateQueries({ queryKey: ['events'] });
      })
      .catch((err: unknown) => {
        if (n === latest.current) setValue(saved.current.ids);
        toast({ text: `Nicht gespeichert – ${errMsg(err)}` });
      });
  };
  return (
    <FieldGroup label="Für wen? (nur in Kompass)">
      <MultiMemberPicker members={members} value={value} onChange={(next) => change(next)} />
      {e.series && (
        <SeriesScope
          value={scope}
          onChange={(to) => {
            setScope(to);
            if (to === 'series') change(value, to);
          }}
        />
      )}
    </FieldGroup>
  );
}

/** Serie: „Nur dieser Termin“ oder „Ganze Serie“ (gilt dann für alle Termine der Serie, auch die einzeln geänderten) */
export function SeriesScope({ value, onChange }: { value: PeopleScope; onChange: (v: PeopleScope) => void }) {
  return (
    <div className="series-scope">
      <Seg
        label="Gilt für"
        value={value}
        onChange={onChange}
        options={[
          ['one', 'Nur dieser Termin'],
          ['series', 'Ganze Serie'],
        ]}
      />
    </div>
  );
}
