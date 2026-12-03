import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { CalView, CalendarEvent, TodoList, User } from '../shared/types';
import { api } from './api';
import { LoginScreen, SetupScreen } from './components/Auth';
import { CalendarView } from './components/calendar';
import { EventModal } from './components/event/EventModal';
import { Header } from './components/header/Header';
import { MealPlanner } from './components/MealPlanner';
import { Onboarding } from './components/Onboarding';
import { SearchOverlay } from './components/SearchOverlay';
import { SettingsView } from './components/settings';
import { Sidebar } from './components/Sidebar';
import { ChoresView } from './components/todos/ChoresView';
import { ListsView } from './components/todos/ListsView';
import { QuickAddModal } from './components/todos/QuickAddModal';
import { ToastBar } from './components/ui';
import { Ctx, type AppCtx, type EventDraft, type Toast, type View } from './ctx';
import { useLive, useMedia, useMembers, useNow, useSettings } from './hooks';
import { effectiveTheme, loadPrefs, storePrefs, type DevicePrefs } from './lib/prefs';
import { setWantAwake } from './lib/system';

const VIEWS: View[] = ['calendar', 'chores', 'lists', 'meals', 'settings'];
const THEME_META: Record<string, string> = { light: '#fbfcfb', dark: '#13232a', wood: '#5f3b20' };

const viewFromHash = (): View => {
  const v = location.hash.replace('#/', '').split('?')[0] as View;
  return VIEWS.includes(v) ? v : 'calendar';
};

function Splash({ text }: { text: string }) {
  return <div className="auth"><span className="muted">{text}</span></div>;
}

export default function App() {
  const auth = useQuery({ queryKey: ['auth'], queryFn: api.authStatus, retry: 3 });
  useEffect(() => { if (!auth.data?.user) document.documentElement.dataset.theme = 'light'; }, [auth.data?.user]);
  if (auth.isPending) return <Splash text="Lade …" />;
  if (auth.isError) return <Splash text="Server nicht erreichbar …" />;
  if (auth.data.setupRequired) return <SetupScreen />;
  if (!auth.data.user) return <LoginScreen />;
  return <Shell me={auth.data.user} />;
}

function Shell({ me }: { me: User }) {
  const settings = useSettings();
  const members = useMembers();
  const online = useLive();
  const compact = useMedia('(max-width: 760px)');
  const hourNow = useNow(60_000);

  const [prefs, setPrefsState] = useState<DevicePrefs>(loadPrefs);
  const setPrefs = useCallback((p: Partial<DevicePrefs>) => setPrefsState((cur) => { const n = { ...cur, ...p }; storePrefs(n); return n; }), []);

  const [view, setView] = useState<View>(viewFromHash);
  const [filter, setFilter] = useState<string[]>([]);
  const [cal, setCalState] = useState<{ anchor: Date; mode: CalView | null; school: boolean }>({ anchor: new Date(), mode: null, school: false });
  const [eventSrc, setEventSrc] = useState<CalendarEvent | EventDraft | null>(null);
  const [quick, setQuick] = useState<TodoList | null>(null);
  const [search, setSearch] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const showToast = useCallback((t: Toast) => {
    setToast(t);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 6000);
  }, []);

  // Startansicht: Geraet > Familie (Standard: Woche Mo–So)
  const s = settings.data;
  const startView: CalView = prefs.view !== 'family' ? prefs.view : s?.calendar.defaultView ?? 'week';
  // Stundenplan blaettert wochenweise
  const mode = cal.school ? 'week' : cal.mode ?? startView;

  const go = useCallback((v: View) => { setView(v); history.replaceState(null, '', `#/${v}`); }, []);
  const setCal = useCallback((p: Partial<{ anchor: Date; mode: CalView; school: boolean }>) => setCalState((c) => ({ ...c, ...p })), []);

  // Design: Geraet > Familie; "Auto" nach Uhrzeit
  const theme = s ? effectiveTheme(s.theme, prefs.theme, hourNow.getHours(), s.autoDark) : 'light';
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_META[theme]);
  }, [theme]);

  // Wand-Display: nach X Min. ohne Beruehrung zurueck zu "Kalender, heute"
  const idleMin = s?.display.idleMinutes ?? 5;
  const idle = useRef<number | undefined>(undefined);
  useEffect(() => {
    const reset = () => {
      window.clearTimeout(idle.current);
      if (!idleMin) return;
      idle.current = window.setTimeout(() => {
        if (viewFromHash() === 'settings') return;
        setEventSrc(null); setQuick(null); setSearch(false); setFilter([]);
        go('calendar'); setCalState({ anchor: new Date(), mode: null, school: false });
      }, idleMin * 60_000);
    };
    reset();
    window.addEventListener('pointerdown', reset, { passive: true });
    return () => { window.removeEventListener('pointerdown', reset); window.clearTimeout(idle.current); };
  }, [go, idleMin]);

  // Rueckkehr von der Google/Microsoft-Anmeldung: #/settings?sync=ok|Fehlertext
  useEffect(() => {
    const r = new URLSearchParams(location.hash.split('?')[1] ?? '').get('sync');
    if (!r) return;
    showToast({ text: r === 'ok' ? '✓ Kalender verbunden' : `Verbindung fehlgeschlagen: ${r}` });
    history.replaceState(null, '', '#/settings');
  }, [showToast]);

  useEffect(() => {
    const first = () => setWantAwake(true);
    window.addEventListener('pointerdown', first, { once: true });
    const onHash = () => setView(viewFromHash());
    window.addEventListener('hashchange', onHash);
    return () => { window.removeEventListener('pointerdown', first); window.removeEventListener('hashchange', onHash); };
  }, []);

  const ctx = useMemo<AppCtx | null>(() => (s && members.data ? {
    me, members: members.data, settings: s, prefs, setPrefs,
    canManage: me.role !== 'display', isAdmin: me.role === 'admin', compact,
    filter,
    toggleFilter: (id) => setFilter((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id])),
    clearFilter: () => setFilter([]),
    view, go, cal: { anchor: cal.anchor, mode, school: cal.school }, setCal,
    openEvent: setEventSrc, quickAdd: setQuick, openSearch: () => setSearch(true), toast: showToast,
  } : null), [me, s, members.data, prefs, setPrefs, compact, filter, view, go, cal.anchor, cal.school, mode, setCal, showToast]);

  if (!ctx) return <Splash text={settings.isError || members.isError ? 'Server nicht erreichbar …' : 'Lade …'} />;
  const myPerson = ctx.members.find((m) => m.id === me.memberId);

  return (
    <Ctx.Provider value={ctx}>
      <div className="app">
        <Sidebar />
        <main className="main">
          <Header online={online} />
          <div className="main-body">
            {view === 'calendar' && <CalendarView />}
            {view === 'chores' && <ChoresView />}
            {view === 'lists' && <ListsView />}
            {view === 'meals' && <MealPlanner />}
            {view === 'settings' && <SettingsView />}
          </div>
        </main>
      </div>
      {eventSrc && <EventModal src={eventSrc} onClose={() => setEventSrc(null)} />}
      {quick && <QuickAddModal list={quick} onClose={() => setQuick(null)} />}
      {search && <SearchOverlay onClose={() => setSearch(false)} />}
      {toast && <ToastBar text={toast.text} onUndo={toast.undo} onClose={() => setToast(null)} />}
      {!me.onboardedAt && me.role !== 'display' && myPerson && <Onboarding person={myPerson} />}
    </Ctx.Provider>
  );
}
