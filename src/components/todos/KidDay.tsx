// „Mein Tag“ fürs Kind: große Bildkarten zum Abhaken, nach Tageszeit. Ganzer Bildschirm, für Kinderhände.
// Oben eine große Zahl: alle Sterne (mit Stufen) bzw. Sterne der Woche (ohne Stufen); die Woche sonst als kleine Sterne-Reihe.
// Kind mit Wochenziel (ältere Kinder): statt Sternen, Stufen und Belohnungen nur der Weg zum eigenen Ziel der Woche.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Gift, ListPlus, Users, Volume2, X } from 'lucide-react';
import { choreIcon, finishesDay, readAloud, slotOf, SLOTS, starsFromTomorrow } from '../../../shared/kidday';
import { canSpeak, speak, stopSpeaking } from '../../addons/tts/speak';
import { cardSay, headStars, KID_RETRY } from '../../../shared/kidSay';
import { flyStar } from '../../lib/starFlight';
import { KidCheer } from './KidCheer';
import { RewardShop } from './RewardShop';
import { KidCountdown } from './KidCountdown';
import { countdownText, type Countdown } from '../../../shared/countdown';
import { dayKey } from '../../lib/date';
import type { Member, Todo } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useDialog, useStars, useTapGuard, useTodoMutations, useTodos } from '../../hooks';
import { createPortal } from 'react-dom';
import { KidRank } from './KidRank';
import { KidGoal } from './KidGoal';
import { goalSay, goalState } from '../../../shared/weekGoal';
import { TemplatePicker } from './TemplatePicker';
import { cssVars, Face } from '../ui';

/** soon = Countdown für Vorfreude (leer = aus) */
export function KidDay({ member, todos, soon = [], onClose }: { member: Member; todos: Todo[]; soon?: Countdown[]; onClose: () => void }) {
  const { toggle } = useTodoMutations();
  const { settings, me, toast, canCreate } = useApp();
  const all = useTodos().data ?? [];
  const [tpl, setTpl] = useState(false);
  const [shop, setShop] = useState(false);
  const ref = useDialog(onClose); // Vorlagen-Fenster liegt darüber und fängt Escape zuerst ab (oberstes <dialog>)
  useEffect(() => () => stopSpeaking(), []); // geschlossen (X, Escape, Wechsel) ⇒ nicht weiter vorlesen
  const count = useStars().data?.[member.id];
  const ranks = settings.todos.ranks;
  const goal = settings.todos.weekGoals[member.id];
  const rewards = settings.todos.rewards && !goal;
  const head = goal
    ? { n: count?.week ?? 0, label: `von ${goal.goal}`, say: goalSay(goalState(count?.week ?? 0, goal), goal.allowance) }
    : headStars(count, { ranks, rewards });
  const [cheer, setCheer] = useState(false);
  const [just, setJust] = useState<string | null>(null); // eben abgehakt ⇒ Bild hüpft, Haken springt herein
  const endCheer = useCallback(() => setCheer(false), []);
  const target = useRef<HTMLSpanElement>(null);
  const bump = useBump(count === undefined ? undefined : head.n);
  const open = todos.filter((t) => !t.done).length;
  const today = dayKey(new Date());
  // hier am Wand-iPad heute angelegt ⇒ Stern erst ab morgen (Regel wie am Server)
  // „Ohne Stern weiterführen“: zählt gar nicht – also auch kein „ab morgen“
  const later = (t: Todo) =>
    !t.noStar && starsFromTomorrow(dayKey(new Date(t.createdAt)), me.role === 'display' && t.createdBy === me.id, today);
  // Doppel-Tipp auf dieselbe Karte: nicht gleich wieder aufhaken (Stern bliebe sonst weg) – bewusst später geht
  const guard = useTapGuard();
  const tap = (t: Todo, card: Element) => {
    if (!guard.take(t.id, 500)) return;
    if (!t.done && !later(t) && !t.noStar && !goal) flyStar(card, target.current);
    // letzte offene Aufgabe: Sternenregen, bewusst ohne Ansage (Wunsch der Familie) – „Vorlesen“ sagt das Lob weiterhin
    if (!t.done) {
      setJust(t.id);
      window.setTimeout(() => setJust((j) => (j === t.id ? null : j)), 900);
    }
    if (finishesDay(todos, t.id)) setCheer(true);
    toggle.mutate(
      { id: t.id, done: !t.done, ...(t.memberId === null ? { by: member.id } : {}) },
      {
        // sonst springt der Haken still zurück, obwohl der Stern schon aufgeblitzt ist
        onError: () => {
          setCheer(false);
          toast({ text: `⚠️ ${KID_RETRY}` });
          if (canSpeak()) speak(KID_RETRY);
        },
      },
    );
  };
  return createPortal(
    <dialog ref={ref} className="kidday" style={cssVars({ '--c': member.color })} aria-label={`Mein Tag – ${member.name}`}>
      <header className="kid-head">
        <span className="kid-face">
          <Face member={member} />
        </span>
        <div className="grow">
          <h2>Mein Tag</h2>
          <div className="sub">
            {todos.length === 0 ? (
              'Heute nichts zu tun'
            ) : open === 0 ? (
              <>
                Alles geschafft! <span aria-hidden>🎉</span>
              </>
            ) : (
              `Noch ${open} ${open === 1 ? 'Aufgabe' : 'Aufgaben'}`
            )}
          </div>
        </div>
        <div className="kid-stars">
          <span className="sr-only">{head.say}</span>
          <span aria-hidden key={bump} ref={target} className={bump ? 'kid-n bump' : 'kid-n'}>
            <i className="kid-twinkle">{goal ? '🎯' : '⭐'}</i> {head.n}
          </span>
          {head.label && <small aria-hidden>{head.label}</small>}
        </div>
        {canSpeak() && (
          <button
            className="btn ghost icon"
            onClick={() =>
              speak(`${readAloud(member.name, todos)} ${goal ? head.say : ''} ${countdownText(soon)}`.replace(/\s+/g, ' ').trim())
            }
            aria-label="Vorlesen"
          >
            <Volume2 size={28} />
          </button>
        )}
        <button className="btn ghost icon" onClick={onClose} aria-label="Schließen">
          <X size={28} />
        </button>
      </header>
      {soon.length > 0 && <KidCountdown list={soon} />}
      {goal && <KidGoal week={count?.week} goal={goal} />}
      {ranks && !goal && (
        <KidRank memberId={member.id} color={member.color} total={count?.total} seen={count?.seen ?? -1} week={count?.week ?? 0} />
      )}
      <div className="kid-body">
        {SLOTS.map((slot) => {
          const list = todos.filter((t) => slotOf(t, settings.todos.routines) === slot);
          if (!list.length) return null;
          return (
            <section key={slot}>
              {slot !== 'Heute' || list.length !== todos.length ? <h3>{slot}</h3> : null}
              <div className="kid-cards">
                {list.map((t) => {
                  const { icon, text } = choreIcon(t.title);
                  return (
                    <button
                      key={t.id}
                      className={`kid-card press${t.done ? ' done' : ''}${just === t.id ? ' just' : ''}`}
                      aria-pressed={t.done}
                      onClick={(e) => tap(t, e.currentTarget)}
                      aria-label={cardSay({ text, time: t.remind?.time, forAll: t.memberId === null, later: later(t), goal: !!goal })}
                    >
                      <span className="pic" aria-hidden>
                        {icon}
                      </span>
                      <span className="label">{text}</span>
                      {t.remind && <span className="when">{t.remind.time}</span>}
                      {t.memberId === null && (
                        <span className="for-all" aria-hidden>
                          <Users size={16} /> für alle
                        </span>
                      )}
                      {later(t) && <span className="when">{goal ? 'zählt ab morgen' : '⭐ ab morgen'}</span>}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
        <div className="kid-actions">
          {rewards && (
            <button className="btn kid-more" onClick={() => setShop(true)}>
              <Gift size={24} /> Belohnungen
            </button>
          )}
          {settings.todos.templates && canCreate && (
            <button className="btn ghost kid-more" onClick={() => setTpl(true)}>
              <ListPlus size={24} /> Aufgabe dazunehmen
            </button>
          )}
        </div>
      </div>
      {cheer && <KidCheer onDone={endCheer} />}
      {shop && <RewardShop member={member} spendable={count?.spendable ?? 0} onClose={() => setShop(false)} />}
      {tpl && <TemplatePicker member={member} kid todos={all.filter((t) => t.list === 'chores')} onClose={() => setTpl(false)} />}
    </dialog>,
    document.body,
  );
}

/** Zählt hoch, sobald die Sternzahl steigt (nicht beim ersten Laden, nicht beim Einlösen) – neuer Wert ⇒ Zahl hüpft */
function useBump(n: number | undefined) {
  const prev = useRef(n);
  const [bump, setBump] = useState(0);
  useEffect(() => {
    if (n !== undefined && prev.current !== undefined && n > prev.current) setBump((b) => b + 1);
    prev.current = n;
  }, [n]);
  return bump;
}
