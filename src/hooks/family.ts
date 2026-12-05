// Belohnungen und Wichtige Nummern: Abfragen + Änderungen (nach jeder Änderung neu laden; Live-Sync hält andere Geräte aktuell).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { familyApi } from '../apiFamily';

export const useRewards = (enabled = true) => useQuery({ queryKey: ['rewards'], queryFn: familyApi.rewards, enabled });
export const useContacts = (enabled = true) => useQuery({ queryKey: ['contacts'], queryFn: familyApi.contacts, enabled });

/** Mutation, danach betroffene Daten neu laden (Sterne gehören bei Belohnungen dazu) */
export function useFamilyMutation<A extends unknown[], R>(fn: (...a: A) => Promise<R>, keys: string[][]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: A) => fn(...a),
    onSettled: () => Promise.all(keys.map((k) => qc.invalidateQueries({ queryKey: k }))),
  });
}
export const REWARD_KEYS = [['rewards'], ['stars']];
export const CONTACT_KEYS = [['contacts']];
