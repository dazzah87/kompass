// Belohnungen und Wichtige Nummern: Abfragen + Änderungen (nach jeder Änderung neu laden; Live-Sync hält andere Geräte aktuell).
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { familyApi } from '../apiFamily';
import { setUnlockedUntil } from '../lib/pinGate';

export const useRewards = (enabled = true) => useQuery({ queryKey: ['rewards'], queryFn: familyApi.rewards, enabled });
export const useContacts = (enabled = true) => useQuery({ queryKey: ['contacts'], queryFn: familyApi.contacts, enabled });

/** Mutation, danach betroffene Daten neu laden (Sterne gehören bei Belohnungen dazu).
 *  errorShown: die Stelle zeigt Fehler selbst (sonst Hinweis unten, src/lib/mutationErrors.ts) */
export function useFamilyMutation<A extends unknown[], R>(fn: (...a: A) => Promise<R>, keys: string[][], errorShown = false) {
  const qc = useQueryClient();
  return useMutation({
    meta: { errorShown },
    mutationFn: (a: A) => fn(...a),
    onSettled: () => Promise.all(keys.map((k) => qc.invalidateQueries({ queryKey: k }))),
  });
}
export const REWARD_KEYS = [['rewards'], ['stars']];
export const CONTACT_KEYS = [['contacts']];

/** Eltern-Modus am Wand-iPad: bis wann entsperrt (nach richtiger Eltern-PIN, 2 Min.) – läuft von selbst ab */
export function useParentMode(isWall: boolean) {
  // Restzeit vom Server ⇒ Ende nach der eigenen Uhr (Uhren von iPad und Server können abweichen)
  const q = useQuery({
    queryKey: ['pin'],
    queryFn: async () => {
      const r = await familyApi.pin();
      return { set: r.set, until: r.left === null ? null : Date.now() + r.left, locked: r.locked };
    },
    enabled: isWall,
  });
  const until = q.data?.until ?? null;
  const [, rerender] = useState(0);
  useEffect(() => {
    setUnlockedUntil(until);
    const ms = (until ?? 0) - Date.now();
    if (ms <= 0) return;
    const id = window.setTimeout(() => {
      setUnlockedUntil(null);
      rerender((n) => n + 1);
    }, ms + 50);
    return () => window.clearTimeout(id);
  }, [until]);
  return { pinSet: q.data?.set ?? false, pinLocked: q.data?.locked ?? 0, until, unlocked: isWall && until !== null && until > Date.now() };
}
