import { describe, expect, it } from 'vitest';
import { createWakeKeeper, type WakeApi, type WakeSentinel } from './wakeLock';

/** Nachbau von navigator.wakeLock: anfordern klappt nur mit „Tippen“ (wie Safari) */
function fakeApi() {
  const st = { gesture: true, requests: 0, live: [] as (WakeSentinel & { drop(): void })[] };
  const api: WakeApi = {
    async request() {
      st.requests++;
      if (!st.gesture) throw new DOMException('Permission was denied', 'NotAllowedError');
      const fs: (() => void)[] = [];
      const s = {
        addEventListener: (_: 'release', f: () => void) => {
          fs.push(f);
        },
        release: async () => s.drop(),
        drop: () => {
          st.live = st.live.filter((x) => x !== s);
          fs.forEach((f) => f());
        },
      };
      st.live.push(s);
      return s;
    },
  };
  return { api, st };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('createWakeKeeper', () => {
  it('nach Freigabe durch das System hält das nächste Tippen den Bildschirm wieder wach', async () => {
    const { api, st } = fakeApi();
    const k = createWakeKeeper(api);
    k.setWant(true);
    await tick();
    expect(k.isAwake()).toBe(true);
    st.live[0]!.drop(); // iPad gibt die Sperre frei (z. B. kurz gesperrt, App-Wechsel)
    expect(k.isAwake()).toBe(false);
    st.gesture = false;
    k.poke();
    await tick(); // wieder sichtbar, aber ohne Tippen: Safari lehnt ab
    expect(k.isAwake()).toBe(false);
    st.gesture = true;
    k.poke();
    await tick(); // nächstes Tippen
    expect(k.isAwake()).toBe(true);
    k.poke();
    await tick();
    expect(st.requests).toBe(3); // mit Sperre fordert Tippen nichts doppelt an
  });

  it('Ruhemodus gibt frei, danach fordert Tippen neu an; aus = nie anfordern', async () => {
    const { api, st } = fakeApi();
    const k = createWakeKeeper(api);
    k.setWant(true);
    await tick();
    k.setResting(true);
    await tick();
    expect(k.isAwake()).toBe(false);
    k.poke();
    await tick();
    expect(k.isAwake()).toBe(false); // nachts bleibt es aus
    k.setResting(false);
    await tick();
    expect(k.isAwake()).toBe(true);
    k.setWant(false);
    await tick();
    expect(k.isAwake()).toBe(false);
    const n = st.requests;
    k.poke();
    await tick();
    expect(st.requests).toBe(n);
  });

  it('meldet Änderungen, ausgeschaltet während der Anfrage gibt sofort frei, ohne API kein Fehler', async () => {
    const { api, st } = fakeApi();
    const k = createWakeKeeper(api);
    let calls = 0;
    const off = k.subscribe(() => {
      calls++;
    });
    k.setWant(true);
    k.setWant(false);
    await tick();
    expect(k.isAwake()).toBe(false);
    expect(st.live).toHaveLength(0);
    k.setWant(true);
    await tick();
    expect(calls).toBe(1);
    off();
    const none = createWakeKeeper(undefined);
    none.setWant(true);
    none.poke();
    await tick();
    expect(none.isAwake()).toBe(false);
  });
});
