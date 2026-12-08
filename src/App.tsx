import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PinHost } from './components/PinHost';
import { useQuery } from '@tanstack/react-query';
import type { CalView, CalendarEvent, TodoList, User } from '../shared/types';
import { api } from './api';
import { LoginScreen, SetupScreen } from './components/Auth';
import { Header } from './components/header/Header';
import { EventModal, Onboarding, SearchOverlay, KioskGuide } from './components/lazy';
import { kioskSeen, markKioskSeen } from './lib/kiosk';
import { Sidebar } from './components/Sidebar';
import { KidDayHost } from './components/todos/KidDayHost';
import { TodoModal } from './components/todos/TodoModal';
import { QuietScreen } from './components/QuietScreen';
import { EveningDim } from './components/EveningDim';
import { OfflineBar } from './components/OfflineBar';
import { ReminderBar } from './components/ReminderBar';
import { MainBody } from './components/MainBody';
import { ToastBar } from './components/ui';
import { hideToast, showToast, useDayChange, useIdle, useSyncReturn, useToast } from './appHooks';
import { rollAnchor } from './lib/dayChange';
import { gearTarget } from './lib/gear';
import { homeCal } from './lib/home';
import { mayCreate } from './lib/pinGate';
import { Ctx, type AppCtx, type EventDraft, type View } from './ctx';
import { hourStep, useEventsReserve, useLive, useMedia, useMembers, useNow, useParentMode, useSettings } from './hooks';
import { effectiveTheme, loadPrefs, storePrefs, type DevicePrefs } from './lib/prefs';
import { setWantAwake } from './lib/system';
import { listenForPushNavigation } from './lib/push';
import { toggleMember } from './lib/filter';

const VIEWS: View[] = ['calendar', 'school', 'chores', 'lists', 'meals', 'vacation', 'contacts', 'settings'];
const THEME_META = { light: '#fbfcfb', dark: '#13232a', wood: '#5f3b20' } as Record<string, string> & { light: string };

const viewFromHash = (): View => {
  const v = location.hash.replace('#/', '').split('?')[0] as View;
  return VIEWS.includes(v) ? v : 'calendar';
};

function Splash({ text }: { text: string }) {
  return <div className="auth"><span className="muted">{text}</span></div>;
}

/** Meldung unten: liest den Meldungs-Speicher selbst, damit eine Meldung nicht die ganze App neu zeichnet */
function ToastHost() {
  const toast = useToast();
  return toast && <ToastBar text={toast.text} onUndo={toast.undo} onClose={hideToast} />;
}

export default function App() {
  const auth = useQuery({ queryKey: ['auth'], queryFn: api.authStatus, retry: 3 });
  // Login-Seite immer hell; solange die Anmeldung noch lädt, bleibt das Design aus public/theme-boot.js
  const loggedOut = Boolean(auth.data && !auth.data.user);
  useEffect(() => {
    if (!loggedOut) return;
    document.documentElement.dataset.theme = 'light';
    document.documentElement.style.colorScheme = '';
  }, [loggedOut]);
  if (auth.isPending) return <Splash text="Lade …" />;
  // nur ohne gemerkten Stand: sonst zeigt die App den letzten Stand (Hinweis oben, src/components/OfflineBar.tsx)
  if (auth.isError && !auth.data) return <Splash text="Kompass-Rechner nicht erreichbar …" />;
  if (auth.data.setupRequired) return <SetupScreen />;
  if (!auth.data.user) return <LoginScreen />;
  return <Shell me={auth.data.user} />;
}

function Shell({ me }: { me: User }) {
  const settings = useSettings();
  const members = useMembers();
  const online = useLive();
  useEventsReserve(); // Vorrat für den Ausfall (src/lib/offline.ts)
  const compact = useMedia('(max-width: 760px)');
  // nur Stunde und Tag zählen (Design „Auto“, Mitternacht): Shell zeichnet einmal pro Stunde statt jede Minute neu
  const hourNow = useNow(60_000, hourStep);

  const [prefs, setPrefsState] = useState<DevicePrefs>(loadPrefs);
  const setPrefs = useCallback((p: Partial<DevicePrefs>) => setPrefsState((cur) => { const n = { ...cur, ...p }; storePrefs(n); return n; }), []);

  const [view, setView] = useState<View>(viewFromHash);
  const [filter, setFilter] = useState<string[]>([]);
  const [cal, setCalState] = useState<{ anchor: Date; mode: CalView | null }>({ anchor: new Date(), mode: null });
  const [eventSrc, setEventSrc] = useState<CalendarEvent | EventDraft | null>(null);
  const [quick, setQuick] = useState<TodoList | null>(null);
  const [search, setSearch] = useState(false);
  const [kidDay, setKidDay] = useState<string | null>(null);
  // Wand-iPad: beim ersten Start die Einrichtungs-Anleitung (Geführter Zugriff, Auto-Sperre, Laden)
  const [kiosk, setKiosk] = useState(() => me.role === 'display' && !kioskSeen(localStorage));
  useSyncReturn(showToast);

  // Startansicht: Geraet > Familie (Standard: Woche Mo–So)
  const s = settings.data;
  const startView: CalView = prefs.view !== 'family' ? prefs.view : s?.calendar.defaultView ?? 'week';
  // Stundenplan blaettert wochenweise
  const school = view === 'school';
  const mode = school ? 'week' : cal.mode ?? startView;

  const go = useCallback((v: View) => { setView(v); history.replaceState(null, '', `#/${v}`); }, []);
  // zuletzt gesehene Ansicht außer Einstellungen: dorthin führt das Zahnrad zurück
  const lastView = useRef<View>(view);
  useEffect(() => { if (view !== 'settings') lastView.current = view; }, [view]);
  const setCal = useCallback((p: Partial<{ anchor: Date; mode: CalView }>) => setCalState((c) => ({ ...c, ...p })), []);

  // Design: Geraet > Familie; "Auto" nach Uhrzeit
  const theme = s ? effectiveTheme(s.theme, prefs.theme, hourNow.getHours(), s.autoDark) : 'light';
  const loaded = Boolean(s);
  useEffect(() => {
    // Solange die Einstellungen laden, bleibt das Design aus public/theme-boot.js (kein Blitz)
    if (!loaded) return;
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = ''; // ab jetzt gilt color-scheme aus theme.css
    // für den nächsten Start: theme-boot.js setzt das Design schon vor dem ersten Bild
    try { localStorage.setItem('pk.theme', theme); } catch { /* privater Modus: dann eben nicht merken */ }
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_META[theme] ?? THEME_META.light);
  }, [theme, loaded]);
  // Farbe für „Alle“ (Einstellungen → Familie) ersetzt das Grau überall, wo var(--family) steht
  const familyColor = s?.familyColor ?? '';
  useEffect(() => { const st = document.documentElement.style; if (familyColor) st.setProperty('--family', familyColor); else st.removeProperty('--family'); }, [familyColor]);

  // Startansicht: Kalender, heute, Familien-Ansicht. Logo behält die gewählte Kalenderansicht,
  // Wand-Display nach X Min. ohne Berührung zurück zur eingestellten Startansicht (src/lib/home.ts)
  const home = useCallback((keepView: boolean) => {
    setEventSrc(null); setQuick(null); setSearch(false); setKidDay(null); setFilter([]);
    go('calendar'); setCalState((c) => homeCal(c, new Date(), keepView));
  }, [go]);
  const goHome = useCallback(() => home(true), [home]);
  const backHome = useCallback(() => { if (viewFromHash() !== 'settings') home(false); }, [home]);
  useIdle(s?.display.idleMinutes ?? 5, backHome);
  // Mitternacht: wer „heute“ ansah, sieht den neuen Tag; Aufgaben und Sterne laden neu
  useDayChange(hourNow, useCallback((prev: string) => setCalState((c) => ({ ...c, anchor: rollAnchor(c.anchor, prev, new Date()) })), []));

  useEffect(() => {
    const onHash = () => setView(viewFromHash());
    window.addEventListener('hashchange', onHash);
    const stopPush = listenForPushNavigation();
    return () => { window.removeEventListener('hashchange', onHash); stopPush(); };
  }, []);
  // Stundenplan abgeschaltet (Allgemein → Funktionen): alte Links/Lesezeichen auf #/school landen im Kalender
  const schoolOff = s?.features.school === false;
  useEffect(() => { if (schoolOff && view === 'school') go('calendar'); }, [schoolOff, view, go]);
  // Bildschirm wachhalten nach Geraete-Einstellung (angefordert wird beim naechsten Tippen, siehe lib/system.ts)
  useEffect(() => { setWantAwake(prefs.awake); }, [prefs.awake]);

  // Wand-iPad: nach Eltern-PIN kurz Eltern-Rechte (Server prüft mit)
  const parent = useParentMode(me.role === 'display');
  const ctx = useMemo<AppCtx | null>(() => (s && members.data ? {
    me, members: members.data, settings: s, prefs, setPrefs,
    canManage: me.role !== 'display' || parent.unlocked, canCreate: mayCreate(me.role !== 'display' || parent.unlocked, s.wall.kidsCreate), isAdmin: me.role === 'admin', compact,
    filter,
    toggleFilter: (id) => setFilter((f) => toggleMember(f, id, members.data!.map((m) => m.id))),
    clearFilter: () => setFilter([]),
    view, go, goHome, toggleSettings: () => go(gearTarget(view, lastView.current)), cal: { anchor: cal.anchor, mode, school }, setCal,
    openEvent: setEventSrc, quickAdd: setQuick, openSearch: () => setSearch(true), openKidDay: setKidDay, toast: showToast,
  } : null), [me, s, members.data, prefs, setPrefs, parent.unlocked, compact, filter, view, go, goHome, cal.anchor, school, mode, setCal]);

  if (!ctx) return <Splash text={settings.isError || members.isError ? 'Kompass-Rechner nicht erreichbar …' : 'Lade …'} />;
  const myPerson = ctx.members.find((m) => m.id === me.memberId);

  return (
    <Ctx.Provider value={ctx}>
      <div className="app">
        <Sidebar />
        <main className="main">
          <Header online={online} />
          <OfflineBar online={online} />
          <ReminderBar />
          <MainBody />
        </main>
      </div>
      {eventSrc && <EventModal src={eventSrc} onClose={() => setEventSrc(null)} />}
      {quick && <TodoModal list={quick} onClose={() => setQuick(null)} />}
      {search && <SearchOverlay onClose={() => setSearch(false)} />}
      {kidDay && <KidDayHost memberId={kidDay} onClose={() => setKidDay(null)} />}
      {me.role === 'display' && <PinHost />}
      <ToastHost />
      <EveningDim />
      <QuietScreen />
      {!me.onboardedAt && me.role !== 'display' && myPerson && <Onboarding person={myPerson} />}
      {kiosk && <KioskGuide onClose={() => { markKioskSeen(localStorage); setKiosk(false); }} />}
    </Ctx.Provider>
  );
}
