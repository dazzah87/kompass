// „Wer fährt, wer holt ab?“ – freiwillig, nur bei Terminen mit Kind. Antippen speichert sofort (nur in Kompass),
// nochmal antippen nimmt die Person wieder heraus. Bei Serien gilt es nur für diesen einen Termin.
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import type { RideInfo } from '../../../shared/rides';
import { isKidAmong } from '../../../shared/timetable';
import type { CalendarEvent, Member } from '../../../shared/types';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { dayKey } from '../../lib/date';
import { Avatar, FieldGroup } from '../ui';
import { errMsg } from '../../lib/mutationErrors';

/** Fahrdienst anbieten? Nur bei Terminen mit (mindestens) einem Kind und wenn es Erwachsene gibt */
export const drivers = (e: Pick<CalendarEvent, 'memberIds'>, members: Member[], day = dayKey(new Date())): Member[] => {
  if (!e.memberIds.some((id) => members.some((m) => m.id === id && isKidAmong(m, members, day)))) return [];
  return members.filter((m) => !isKidAmong(m, members, day));
};

export function RideChoice({ e, adults }: { e: CalendarEvent; adults: Member[] }) {
  const { toast } = useApp();
  const qc = useQueryClient();
  const [value, setValue] = useState<RideInfo>(e.ride ?? {});
  // Schnelles Tippen: zurückgesetzt wird nur bei der letzten Anfrage, auf den zuletzt bestätigten Stand
  const saved = useRef({ n: 0, ride: e.ride ?? {} });
  const latest = useRef(0);
  const pick = (key: keyof RideInfo, id: string) => {
    const next = { ...value, [key]: value[key] === id ? undefined : id };
    const n = ++latest.current;
    setValue(next);
    api
      .setRide(e.id, next, e.end)
      .then(() => {
        if (n > saved.current.n) saved.current = { n, ride: next };
        return qc.invalidateQueries({ queryKey: ['events'] });
      })
      .catch((err: unknown) => {
        if (n === latest.current) setValue(saved.current.ride);
        toast({ text: `Nicht gespeichert – ${errMsg(err)}` });
      });
  };
  const row = (key: keyof RideInfo, label: string) => (
    <div className="ride-row">
      <span className="ride-lbl">{label}</span>
      <div className="member-pick">
        {adults.map((m) => (
          <Avatar key={m.id} member={m} size={44} on={value[key] === m.id} onClick={() => pick(key, m.id)} />
        ))}
      </div>
    </div>
  );
  return (
    <FieldGroup label="Wer fährt? (freiwillig)">
      {row('to', 'Bringt')}
      {row('from', 'Holt ab')}
    </FieldGroup>
  );
}
