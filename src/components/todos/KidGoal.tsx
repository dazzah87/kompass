// Wochenziel bei „Mein Tag“ (Ansicht „Liste“, statt Sternen und Stufen): Weg bis zum Ziel der Woche, optional Taschengeld.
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
    <div className="kid-goal">
      <span className="sr-only">{goalSay(s, goal.allowance)}</span>
      <div className="kid-goal-text" aria-hidden>
        <b>{s.reached ? `Wochenziel geschafft: ${s.done} von ${s.goal}` : `Diese Woche ${s.done} von ${s.goal} geschafft`}</b>
        {goal.allowance && (
          <span>{s.reached ? `${euro(goal.allowance)} Taschengeld verdient` : `noch ${s.left} bis ${euro(goal.allowance)}`}</span>
        )}
      </div>
      <div className="bar" style={cssVars({ '--p': s.progress })} aria-hidden>
        <i />
      </div>
    </div>
  );
}
