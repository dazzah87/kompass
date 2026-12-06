import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Backpack, ChevronDown, ChevronUp, KeyRound, Trash2 } from 'lucide-react';
import type { Member } from '../../../shared/types';
import { ageOn } from '../../../shared/birthdays';
import { pastelName } from '../../../shared/palette';
import { canHaveTimetable } from '../../../shared/timetable';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { useCalendars, useSyncAccounts, useTimetables } from '../../hooks';
import { dayKey } from '../../lib/date';
import { schoolEditLink } from '../../lib/schoolLink';
import { Face, cssVars } from '../ui';
import { CalendarAccounts } from './CalendarAccounts';
import { ColorPicker, EmojiPicker } from './ColorPicker';
import { PhotoPicker } from './PhotoPicker';
import { useUndo } from '../../useUndo';

/** Eine Person: Name, Emoji, Lieblingsfarbe, verknuepfte Kalender, Login-Status */
export function PersonCard({ m, login, defaultOpen = false, onCreateLogin }: { m: Member; login?: string; defaultOpen?: boolean; onCreateLogin?: () => void }) {
  const { members, isAdmin, canManage } = useApp();
  const plans = useTimetables();
  const hasPlan = (plans.data ?? []).some((p) => p.memberId === m.id);
  const qc = useQueryClient();
  const cals = useCalendars();
  const [open, setOpen] = useState(defaultOpen);
  const accs = useSyncAccounts();
  const count = (cals.data ?? []).filter((c) => c.memberId === m.id && c.provider !== 'demo').length + (accs.data ?? []).filter((a) => a.memberId === m.id).length;
  const upd = useMutation({ mutationFn: (p: Partial<Member>) => api.updateMember(m.id, p), onSuccess: () => qc.invalidateQueries({ queryKey: ['members'] }) });
  const undo = useUndo();
  const remove = () => undo.later(`member:${m.id}`, `${m.name} entfernt – verknüpfte Kalender und Stundenplan werden getrennt`, () => api.deleteMember(m.id).then(() => qc.invalidateQueries()));
  if (undo.hidden(`member:${m.id}`)) return null;

  return (
    <div className="person" style={cssVars({ '--c': m.color })}>
      <button className="person-head" style={{ width: '100%', textAlign: 'left' }} onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="avatar" style={cssVars({ '--s': '48px', '--c': m.color })}><Face member={m} /></span>
        <div className="grow">
          <b style={{ fontSize: 18 }}>{m.name}</b>
          <span className="hint" style={{ display: 'block' }}>
            {m.birthday && <>{ageOn(m.birthday, dayKey(new Date()))} Jahre · </>}{pastelName(m.color)} · {count === 0 ? <b className="accent-text">noch kein Kalender</b> : `${count} Kalender`} · {login ? <>Login <b>@{login}</b></> : 'ohne Login'}
          </span>
        </div>
        {open ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
      </button>
      {open && (
        <div style={{ marginTop: 14 }}>
          <div className="field"><label>Kalender (Gmail, Outlook/Hotmail, iCloud – Termine erscheinen in dieser Farbe)</label><CalendarAccounts memberId={m.id} /></div>
          <div className="field"><label>Name</label>
            <input key={m.name} defaultValue={m.name} maxLength={30} onBlur={(e) => e.target.value.trim() && e.target.value !== m.name && upd.mutate({ name: e.target.value })} /></div>
          <div className="field"><label>Geburtstag (optional – Alter und Geburtstag erscheinen dann jedes Jahr im Kalender)</label>
            <input type="date" key={m.birthday ?? ''} defaultValue={m.birthday ?? ''} max={dayKey(new Date())} aria-label="Geburtstag"
              onBlur={(e) => e.target.value !== (m.birthday ?? '') && upd.mutate({ birthday: e.target.value || null })} /></div>
          <div className="field"><label>Foto</label><PhotoPicker member={m} /></div>
          <div className="field"><label>Symbol (wenn kein Foto; „Aa“ = Anfangsbuchstabe)</label><EmojiPicker value={m.emoji} onChange={(emoji) => upd.mutate({ emoji })} /></div>
          <div className="field"><label>Lieblingsfarbe</label><ColorPicker value={m.color} members={members} selfId={m.id} onChange={(color) => upd.mutate({ color })} /></div>
          <div className="row" style={{ marginTop: 8 }}>
            {!login && isAdmin && onCreateLogin && <button className="btn ghost sm" onClick={onCreateLogin}><KeyRound size={15} /> Login anlegen</button>}
            {canManage && (hasPlan || canHaveTimetable(m, dayKey(new Date()))) && <a className="btn ghost sm" href={hasPlan ? '#/school' : schoolEditLink(m.id)}><Backpack size={15} /> {hasPlan ? 'Stundenplan ansehen' : 'Stundenplan anlegen'}</a>}
            <span className="grow" />
            <button className="btn danger sm" onClick={remove}>
              <Trash2 size={15} /> Person entfernen
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
