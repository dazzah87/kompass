// Wochenziel bei „Mein Tag“ (ältere Kinder, statt Sternen und Stufen): Weg bis zum Ziel der Woche, optional Taschengeld.
// Nur das eigene Ziel – nie ein Vergleich mit Geschwistern.
import { useEffect, useRef } from 'react';
import { euro, goalSay, goalState, type WeekGoal } from '../../../shared/weekGoal';
import { canSpeak, speak } from '../../addons/tts/speak';
import { cssVars } from '../ui';

export function KidGoal({ week, goal }: { week: number | undefined; goal: WeekGoal }) {
  const s = goalState(week ?? 0, goal);
  const prev = useRef<number | undefined>(undefined);
  useEffect(() => {
    // erst ab dem zweiten bekannten Wert: Öffnen allein ist kein „geschafft“
    if (week === undefined) return;
    if (prev.current !== undefined && prev.current < goal.goal && week >= goal.goal && canSpeak())
      speak(goalSay(goalState(week, goal), goal.allowance));
    prev.current = week;
  }, [week, goal]);
  return (
    <div className={`kid-rank kid-goal${s.reached ? ' reached' : ''}`}>
      <span className="sr-only">{goalSay(s, goal.allowance)}</span>
      <span className="pic" aria-hidden>
        {s.reached ? '🏆' : '🎯'}
      </span>
      <div className="grow" aria-hidden>
        <b>{s.reached ? 'Wochenziel geschafft!' : 'Wochenziel'}</b>
        <div className="bar" style={cssVars({ '--p': s.progress })}>
          <i />
        </div>
        <small>
          {s.reached
            ? goal.allowance
              ? `${euro(goal.allowance)} Taschengeld verdient`
              : 'Super gemacht diese Woche'
            : `${s.done} von ${s.goal} Aufgaben · noch ${s.left}${goal.allowance ? ` bis ${euro(goal.allowance)}` : ''}`}
        </small>
      </div>
    </div>
  );
}
