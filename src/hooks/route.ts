import { useCallback, useEffect, useState } from 'react';
import type { View } from '../ctx';
import { listenForPushNavigation } from '../lib/push';

const VIEWS: View[] = ['today', 'calendar', 'school', 'chores', 'lists', 'vacation', 'contacts', 'home', 'settings'];

/** Ansicht aus der Adresse (`#/chores`); Unbekanntes landet im Kalender. */
export const viewFromHash = (): View => {
  const v = location.hash.replace('#/', '').split('?')[0] as View;
  return VIEWS.includes(v) ? v : 'calendar';
};

/** Aktuelle Ansicht, folgt der Adresse und Tipps auf Erinnerungen (Push). */
export function useHashView() {
  const [view, setView] = useState<View>(viewFromHash);
  const go = useCallback((v: View) => {
    setView(v);
    history.replaceState(null, '', `#/${v}`);
  }, []);
  useEffect(() => {
    const onHash = () => setView(viewFromHash());
    window.addEventListener('hashchange', onHash);
    const stopPush = listenForPushNavigation();
    return () => {
      window.removeEventListener('hashchange', onHash);
      stopPush();
    };
  }, []);
  return { view, go };
}
