// Personen-Filter oben rechts. Leere Liste = „Alle“.

/** Person an-/abwählen. Sind danach alle Personen gewählt, gilt wieder „Alle“ (leere Liste). */
export function toggleMember(filter: string[], id: string, allIds: string[]): string[] {
  const next = filter.includes(id) ? filter.filter((x) => x !== id) : [...filter, id];
  return allIds.length > 0 && allIds.every((x) => next.includes(x)) ? [] : next;
}

/** Wie eine Person oben aussieht: sichtbar (Termine werden gezeigt) und ob sie ausdrücklich gewählt ist. */
export function memberState(filter: string[], id: string): { shown: boolean; picked: boolean } {
  const picked = filter.includes(id);
  return { shown: filter.length === 0 || picked, picked };
}
