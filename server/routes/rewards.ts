// Belohnungen gegen Sterne: Eltern legen fest (manage), alle sehen sie; Kinder lösen am Wand-iPad ein.
// Einlösen verbraucht nur „Sterne zum Einlösen“ – die Stufen zählen weiter alle je gesammelten Sterne.
import { lockedWall, parentUse, pinRequired } from '../elevation.ts';
import { Hono } from 'hono';
import type { Env } from '../auth.ts';
import { MAX_REWARDS, mayUndo, parseReward, redeemMessage, type Redemption, type Reward } from '../../shared/rewards.ts';
import { sendToParents } from '../push/send.ts';
import { redeem, unredeem } from '../stars.ts';
import { getDb, nowIso, save, uid } from '../store.ts';
import { idFor } from '../writeId.ts';
import { f, json } from '../validate.ts';
import { bad, manage, notFound, ok } from './util.ts';

const RewardIn = { title: f.string(), icon: f.string(), cost: f.number() };
/** Eingelöstes der letzten 60 Tage (ältere Erfüllte fallen aus der Liste; der Sternverbrauch bleibt) */
const KEEP_DAYS = 60;

export const rewardRoutes = new Hono<Env>()
  .get('/rewards', (c) => {
    const db = getDb();
    const since = Date.now() - KEEP_DAYS * 86400_000;
    const recent = db.redemptions.filter((r) => !r.doneAt || Date.parse(r.at) >= since).sort((a, b) => b.at.localeCompare(a.at));
    return c.json({ rewards: db.rewards, redemptions: recent }, 200);
  })

  .post('/rewards', manage, json(RewardIn), (c) => {
    const db = getDb();
    if (db.rewards.length >= MAX_REWARDS) return bad(c, `Höchstens ${MAX_REWARDS} Belohnungen`);
    const r = parseReward(c.req.valid('json'));
    if (typeof r === 'string') return bad(c, r);
    const reward: Reward = { id: `rw-${uid()}`, ...r };
    db.rewards.push(reward);
    save('rewards');
    return c.json(reward, 201);
  })

  .patch('/rewards/:id', manage, json(RewardIn), (c) => {
    const reward = getDb().rewards.find((x) => x.id === c.req.param('id'));
    if (!reward) return notFound(c);
    const r = parseReward(c.req.valid('json'), reward);
    if (typeof r === 'string') return bad(c, r);
    Object.assign(reward, r);
    save('rewards');
    return c.json(reward, 200);
  })

  .delete('/rewards/:id', manage, (c) => {
    getDb().rewards = getDb().rewards.filter((x) => x.id !== c.req.param('id'));
    save('rewards');
    return ok(c);
  })

  /** Einlösen (auch Wand-iPad): nur mit genug Sternen und eingeschalteten Belohnungen */
  .post('/rewards/:id/redeem', json({ memberId: f.string(), writeId: f.string() }), (c) => {
    const db = getDb();
    if (!db.settings.todos.rewards) return bad(c, 'Belohnungen sind ausgeschaltet');
    const reward = db.rewards.find((x) => x.id === c.req.param('id'));
    const { memberId, writeId } = c.req.valid('json');
    if (!reward || !memberId || !db.members.some((m) => m.id === memberId)) return notFound(c);
    const id = `rd-${idFor(writeId, c.get('user').id, reward.id, memberId)}`;
    const sent = db.redemptions.find((x) => x.id === id);
    if (sent) return c.json(sent, 200); // schon eingelöst, nur die Antwort ging verloren
    const r: Redemption = {
      id,
      memberId,
      rewardId: reward.id,
      title: reward.title,
      icon: reward.icon,
      cost: reward.cost,
      at: nowIso(),
      doneAt: null,
    };
    if (!redeem(r, reward.cost)) return bad(c, 'Noch nicht genug Sterne');
    save('rewards');
    const kid = db.members.find((m) => m.id === memberId)?.name ?? 'Ein Kind';
    void sendToParents(redeemMessage(r, kid)).catch((e) =>
      console.warn(`Belohnung: Meldung an Eltern nicht verschickt: ${(e as Error).message}`),
    );
    return c.json(r, 201);
  })

  /** Zurücknehmen (Sterne kommen zurück): Eltern immer, Wand-iPad nur kurz danach (vertippt) */
  .delete('/redemptions/:id', (c) => {
    const db = getDb();
    const r = db.redemptions.find((x) => x.id === c.req.param('id'));
    if (!r) return notFound(c);
    if (!mayUndo(r, !lockedWall(c.get('user'), c.get('session')))) return pinRequired(c); // danach nur Eltern (oder Eltern-PIN)
    if (!mayUndo(r, false)) parentUse(c);
    unredeem(r.id);
    save('rewards');
    return ok(c);
  })

  /** Eltern: erfüllt abhaken (oder wieder öffnen) */
  .patch('/redemptions/:id', manage, json({ done: f.boolean() }), (c) => {
    const r = getDb().redemptions.find((x) => x.id === c.req.param('id'));
    if (!r) return notFound(c);
    r.doneAt = c.req.valid('json').done ? nowIso() : null;
    save('rewards');
    return c.json(r, 200);
  });
