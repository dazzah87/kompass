// „Neu“ → „Nummer“ (Plus in der Leiste, nur unter „Nummern“ für Eltern) öffnet das Formular der Nummern-Ansicht.
// Der Wunsch bleibt liegen, bis die Ansicht ihn abholt – sie wird bei Bedarf erst nachgeladen und hört dann noch nicht zu.
const EVENT = 'kompass:new-contact';
let pending = false;

export function requestNewContact() {
  pending = true;
  window.dispatchEvent(new Event(EVENT));
}

/** Liegt ein Wunsch vor? Holt ihn dabei ab (nur einmal wahr). */
export function takeNewContact(): boolean {
  const was = pending;
  pending = false;
  return was;
}

/** Ruft `open` für jeden Wunsch auf, auch für einen, der vor dem Anmelden kam; gibt das Abmelden zurück. */
export function onNewContact(open: () => void): () => void {
  const check = () => { if (takeNewContact()) open(); };
  check();
  window.addEventListener(EVENT, check);
  return () => window.removeEventListener(EVENT, check);
}
