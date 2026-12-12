// Tagesbudget für Anfragen an einen Dienst (Sonos/Home Connect zählen je Tag): darüber fragt Kompass nicht mehr selbst nach.
// Der Tag wechselt um 0:00 UTC – wie bei Sonos und Home Connect.

export function budget(perDay: number, now: () => number = Date.now) {
  let day = '';
  let used = 0;
  return {
    /** n Anfragen nehmen; false = heute nicht mehr */
    take(n: number): boolean {
      const today = new Date(now()).toISOString().slice(0, 10);
      if (today !== day) { day = today; used = 0; }
      if (used + n > perDay) return false;
      used += n;
      return true;
    },
  };
}
