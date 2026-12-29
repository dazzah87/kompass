import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Backpack, ChevronDown, KeyRound, Trash2 } from 'lucide-react';
import type { Member } from '../../../shared/types';
import { ageOn } from '../../../shared/birthdays';
import { isKidAmong } from '../../../shared/timetable';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { fallbackEmojis } from '../../../shared/initial';
import { useCalendars, useSyncAccounts, useTimetables } from '../../hooks';
import { dayKey } from '../../lib/date';
import { schoolEditLink } from '../../lib/schoolLink';
import { Reveal } from '../Reveal';
import { Face, cssVars, Field, FieldGroup, Switch } from '../ui';
import { SetRow } from './common';
import { ColorPicker, EmojiPicker } from './ColorPicker';
import { LeaveFields } from './LeaveFields';
import { PhotoPicker } from './PhotoPicker';
import { useUndo } from '../../useUndo';

/** Eine Person: Name, Emoji, Lieblingsfarbe, Login-Status; Anzahl verbundener Kalender (verbinden: Reiter „Kalender“).
 *  own = eigenes Profil unter Konto: ohne „Person entfernen“ (das geht nur unter Familie) */
export function PersonCard({
  m,
  login,
  defaultOpen = false,
  onCreateLogin,
  own = false,
}: {
  m: Member;
  login?: string;
  defaultOpen?: boolean;
  onCreateLogin?: () => void;
  own?: boolean;
}) {
  const { members, isAdmin, canManage, settings } = useApp();
  const plans = useTimetables();
  const hasPlan = (plans.data ?? []).some((p) => p.memberId === m.id);
  const qc = useQueryClient();
  const cals = useCalendars();
  const [open, setOpen] = useState(defaultOpen);
  const accs = useSyncAccounts();
  const count =
    (cals.data ?? []).filter((c) => c.memberId === m.id && c.provider !== 'demo').length +
    (accs.data ?? []).filter((a) => a.memberId === m.id).length;
  const upd = useMutation({
    mutationFn: (p: Partial<Member>) => api.updateMember(m.id, p),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['members'] }),
  });
  const undo = useUndo();
  const remove = () =>
    undo.later(`member:${m.id}`, `${m.name} entfernt – verknüpfte Kalender und Stundenplan werden getrennt`, () =>
      api.deleteMember(m.id).then(() => qc.invalidateQueries()),
    );
  if (undo.hidden(`member:${m.id}`)) return null;
  const about = [
    m.relative && 'Verwandte',
    m.birthday && `${ageOn(m.birthday, dayKey(new Date()))} Jahre`,
    count ? `${count} Kalender` : 'Kein Kalender',
    own ? '' : login ? `Login @${login}` : 'Kein Login',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="person" style={cssVars({ '--c': m.color })}>
      <button className="person-head u-full u-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="avatar" style={cssVars({ '--s': '48px', '--c': m.color })}>
          <Face member={m} />
        </span>
        <div className="grow">
          <b className="u-fs-lg">{m.name}</b>
          <span className="hint u-block">{about}</span>
        </div>
        <ChevronDown size={20} className={open ? 'fold-ico open' : 'fold-ico'} aria-hidden />
      </button>
      <Reveal open={open}>
        <div className="person-body">
          <Field label="Name">
            <input
              key={m.name}
              defaultValue={m.name}
              maxLength={30}
              onBlur={(e) => e.target.value.trim() && e.target.value !== m.name && upd.mutate({ name: e.target.value })}
            />
          </Field>
          <Field label="Geburtstag (steht dann jedes Jahr im Kalender)">
            <input
              type="date"
              key={m.birthday ?? ''}
              defaultValue={m.birthday ?? ''}
              max={dayKey(new Date())}
              aria-label="Geburtstag"
              onBlur={(e) => e.target.value !== (m.birthday ?? '') && upd.mutate({ birthday: e.target.value || null })}
            />
          </Field>
          {!m.parent && (
            <SetRow title="Verwandte" hint="Zum Beispiel Großeltern" info="Zählt nicht als Kind: ohne „Mein Tag“, Sterne und Stundenplan.">
              <Switch on={!!m.relative} onChange={(relative) => upd.mutate({ relative })} label="Verwandte" />
            </SetRow>
          )}
          <LeaveFields m={m} />
          <FieldGroup label="Foto">
            <PhotoPicker member={m} />
          </FieldGroup>
          <FieldGroup label="Symbol, solange es kein Foto gibt">
            <EmojiPicker
              value={m.emoji || (fallbackEmojis(members).get(m.id) ?? '')}
              photo={!!m.photo}
              onChange={(emoji) => upd.mutate({ emoji })}
            />
          </FieldGroup>
          <FieldGroup label="Lieblingsfarbe">
            <ColorPicker value={m.color} members={members} selfId={m.id} onChange={(color) => upd.mutate({ color })} />
          </FieldGroup>
          <div className="row u-mt-4">
            {!login && isAdmin && onCreateLogin && (
              <button className="btn ghost sm" onClick={onCreateLogin}>
                <KeyRound size={16} /> Login anlegen
              </button>
            )}
            {canManage && settings.features.school && (hasPlan || isKidAmong(m, members, dayKey(new Date()))) && (
              <a className="btn ghost sm" href={hasPlan ? '#/school' : schoolEditLink(m.id)}>
                <Backpack size={16} /> {hasPlan ? 'Stundenplan ansehen' : 'Stundenplan anlegen'}
              </a>
            )}
            <span className="grow" />
            {!own && (
              <button className="btn danger sm" onClick={remove}>
                <Trash2 size={16} /> Person entfernen
              </button>
            )}
          </div>
        </div>
      </Reveal>
    </div>
  );
}
