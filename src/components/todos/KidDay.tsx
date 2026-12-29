// „Mein Tag“ fürs Kind: Aufgaben von heute zum Abhaken. Ganzer Bildschirm, für Kinderhände. Wie es aussieht und was dazugehört
// (Bilder mit Sternen oder Liste mit Wochenziel), legt shared/kidView.ts je Kind fest.
// Oben eine große Zahl: alle Sterne (mit Stufen) bzw. Sterne der Woche (ohne Stufen); die Woche sonst als kleine Sterne-Reihe.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Gift, ListPlus, Volume2, X } from 'lucide-react';
import { finishesDay, readAloud, starsFromTomorrow } from '../../../shared/kidday';
import { canSpeak, speak, stopSpeaking } from '../../addons/tts/speak';
import { headStars, KID_RETRY } from '../../../shared/kidSay';
import { FLIGHT_MS, flyStar } from '../../lib/starFlight';
import { useCountUp } from '../../lib/countUp';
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
import { KidCards, KidRows } from './KidItems';
import { KidWelcome } from './KidWelcome';
import { kidDayRules } from '../../../shared/kidView';
import { firstListOpen } from '../../lib/kidWelcome';
import { goalSay, goalState } from '../../../shared/weekGoal';
import { TemplatePicker } from './TemplatePicker';
import { routineTap } from '../../../shared/settled';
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
  const { view, goal, ranks, rewards } = kidDayRules(settings.todos, member.id);
  const Items = view === 'list' ? KidRows : KidCards;
  const [welcome, setWelcome] = useState(false);
  useEffect(() => {
    if (firstListOpen(member.id, view)) setWelcome(true);
  }, [member.id, view]);
  const head = headStars(count, { ranks, rewards });
  const [cheer, setCheer] = useState(false);
  const [just, setJust] = useState<string | null>(null); // eben abgehakt ⇒ Bild hüpft, Haken springt herein
  const endCheer = useCallback(() => setCheer(false), []);
  const target = useRef<HTMLSpanElement>(null);
  const { shown, bump } = useCountUp(count === undefined ? undefined : head.n, FLIGHT_MS);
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
    // letzte offene Aufgabe: Kompass aus den Bildern des Tages, bewusst ohne Ansage (Wunsch der Familie) – „Vorlesen“ sagt das Lob weiterhin
    if (!t.done) markJust(t.id);
    if (finishesDay(todos, [t.id])) setCheer(true);
    void save([t]);
  };
  const markJust = (id: string) => {
    setJust(id);
    window.setTimeout(() => setJust((j) => (j === id ? null : j)), 900);
  };
  // Sitzende Routine: ein Tipp hakt alle offenen ab; sind alle erledigt, öffnet er die von heute wieder
  const tapAll = (id: string, list: Todo[]) => {
    if (!guard.take(id, 500)) return;
    const turn = routineTap(list, (at) => dayKey(new Date(at)) === today);
    if (!turn[0]?.done) markJust(id);
    const ids = turn.map((t) => t.id);
    if (finishesDay(todos, ids)) setCheer(true);
    void save(turn);
  };
  const save = (list: Todo[]) =>
    Promise.all(
      list.map((t) => toggle.mutateAsync({ id: t.id, done: !t.done, ...(t.memberId === null ? { by: member.id } : {}) })),
      // sonst springt der Haken still zurück, obwohl der Stern schon aufgeblitzt ist
    ).catch(() => {
      setCheer(false);
      toast({ text: `⚠️ ${KID_RETRY}` });
      if (canSpeak()) speak(KID_RETRY);
    });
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
        {!goal && (
          <div className="kid-stars">
            <span className="sr-only">{head.say}</span>
            <span aria-hidden key={bump} ref={target} className={bump ? 'kid-n bump' : 'kid-n'}>
              <i className="kid-twinkle">⭐</i> {shown ?? head.n}
            </span>
            {head.label && <small aria-hidden>{head.label}</small>}
          </div>
        )}
        {canSpeak() && (
          <button
            className="btn ghost icon"
            onClick={() =>
              speak(
                `${readAloud(member.name, todos)} ${goal ? goalSay(goalState(count?.week ?? 0, goal), goal.allowance) : ''} ${countdownText(soon)}`
                  .replace(/\s+/g, ' ')
                  .trim(),
              )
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
      {welcome && view === 'list' && <KidWelcome total={count?.total ?? 0} ranks={settings.todos.ranks} onDone={() => setWelcome(false)} />}
      {soon.length > 0 && <KidCountdown list={soon} />}
      {goal && <KidGoal week={count?.week} goal={goal} />}
      {ranks && (
        <KidRank
          memberId={member.id}
          color={member.color}
          total={count?.total}
          seen={count?.seen ?? -1}
          week={count?.week ?? 0}
          hold={cheer}
        />
      )}
      <div className="kid-body">
        <Items todos={todos} routines={settings.todos.routines} just={just} later={later} onTap={tap} onTapAll={tapAll} />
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
      {cheer && <KidCheer member={member} todos={todos} onDone={endCheer} />}
      {shop && <RewardShop member={member} spendable={count?.spendable ?? 0} onClose={() => setShop(false)} />}
      {tpl && <TemplatePicker member={member} kid todos={all.filter((t) => t.list === 'chores')} onClose={() => setTpl(false)} />}
    </dialog>,
    document.body,
  );
}
