import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { addWeeks, isSameDay } from 'date-fns';
import { ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import type { MealSlot } from '../../shared/types';
import { api } from '../api';
import { useApp } from '../ctx';
import { useMeals, useNow, useSaveSettings } from '../hooks';
import { dayKey, fmt, periodDays } from '../lib/date';
import { Modal } from './ui';
import { ends } from '../../shared/arrays';

const SLOTS: { slot: MealSlot; label: string }[] = [
  { slot: 'breakfast', label: 'Frühstück' }, { slot: 'lunch', label: 'Mittag' }, { slot: 'dinner', label: 'Abend' },
];

/** Vorbereitet, aber per Schalter aus (Einstellungen → Allgemein → Funktionen). API + Daten laufen bereits. */
export function MealPlanner() {
  const { settings, canManage, go } = useApp();
  const save = useSaveSettings();
  if (!settings.features.mealPlanner) {
    return (
      <div className="card" style={{ flex: 1, justifyContent: 'center', marginBottom: 4 }}>
        <div className="locked">
          <Lock size={44} color="var(--muted)" />
          <h2>Essensplaner – bald verfügbar</h2>
          <p className="hint">Der 7-Tage-Essensplan ist vorbereitet, aber noch ausgeschaltet.</p>
          {canManage && (
            <div className="row" style={{ justifyContent: 'center' }}>
              <button className="btn" onClick={() => save.mutate({ features: { mealPlanner: true } })}>Testweise aktivieren</button>
              <button className="btn ghost" onClick={() => go('settings')}>Einstellungen</button>
            </div>
          )}
        </div>
      </div>
    );
  }
  return <Planner />;
}

function Planner() {
  const now = useNow(60_000);
  const qc = useQueryClient();
  const [anchor, setAnchor] = useState(() => new Date());
  const [edit, setEdit] = useState<{ date: string; slot: MealSlot; title: string; label: string } | null>(null);
  const days = periodDays('week', anchor);
  const [mon, sun] = ends(days, anchor);
  const meals = useMeals(dayKey(mon), dayKey(sun), true);
  const set = useMutation({
    mutationFn: (v: { date: string; slot: MealSlot; title: string }) => api.setMeal(v.date, v.slot, v.title),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['meals'] }),
  });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1, minHeight: 0 }}>
      <div className="row">
        <button className="ctl press" onClick={() => setAnchor((a) => addWeeks(a, -1))} aria-label="Vorherige Woche"><ChevronLeft size={18} /></button>
        <button className="pill on" onClick={() => setAnchor(new Date())}>{fmt(mon, 'dd.MM.')} – {fmt(sun, 'dd.MM.')}</button>
        <button className="ctl press" onClick={() => setAnchor((a) => addWeeks(a, 1))} aria-label="Nächste Woche"><ChevronRight size={18} /></button>
      </div>
      <div className="meal-grid">
        <div />
        {days.map((d) => <div key={dayKey(d)} className={`h${isSameDay(d, now) ? ' today' : ''}`}>{fmt(d, 'EEE')}, <span className="n">{fmt(d, 'd.')}</span></div>)}
        {SLOTS.map(({ slot, label }) => (
          <div key={slot} style={{ display: 'contents' }}>
            <div className="rowlabel">{label}</div>
            {days.map((d) => {
              const date = dayKey(d);
              const m = meals.data?.find((x) => x.date === date && x.slot === slot);
              return (
                <button key={date + slot} className={`meal press${m ? '' : ' empty-cell'}`} onClick={() => setEdit({ date, slot, title: m?.title ?? '', label })}>
                  {m ? m.title : '+'}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      {edit && (
        <Modal title={`${edit.label} · ${fmt(new Date(edit.date + 'T12:00'), 'EEEE, d. MMMM')}`} onClose={() => setEdit(null)}>
          <form onSubmit={(e) => { e.preventDefault(); set.mutate(edit); setEdit(null); }}>
            <div className="field"><input autoFocus value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} placeholder="Was gibt es?" aria-label="Gericht" maxLength={120} /></div>
            <div className="row sp">
              <button type="button" className="btn danger" onClick={() => { set.mutate({ ...edit, title: '' }); setEdit(null); }}>Leeren</button>
              <button className="btn" type="submit">Speichern</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
