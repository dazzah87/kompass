// App-Hülle nach dem Anmelden: Leiste, Kopfzeile, Inhalt und Fenster; stellt den App-Kontext (src/ctx.ts) bereit.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PinHost } from './components/PinHost';
import type { CalView, User } from '../shared/types';
import { api } from './api';
import { Header } from './components/header/Header';
import { Onboarding, KioskGuide, warmUp } from './components/lazy';
import { Splash, Unreachable } from './components/Splash';
import { kioskSeen, markKioskSeen } from './lib/kiosk';
import { Sidebar } from './components/Sidebar';
import { OverlayHost } from './components/OverlayHost';
import { QuietScreen } from './components/QuietScreen';
import { EveningDim } from './components/EveningDim';
import { OfflineChip } from './components/header/OfflineChip';
import { ReminderBar } from './components/ReminderBar';
import { AutoHiddenBar } from './components/AutoHiddenBar';
import { MainBody } from './components/MainBody';
import { ToastHost } from './components/overlays';
import { useApplyTheme } from './hooks/theme';
import { useHashView, viewFromHash } from './hooks/route';
import { showToast, useDayChange, useIdle, useSyncReturn } from './appHooks';
import { rollAnchor } from './lib/dayChange';
import { gearTarget } from './lib/gear';
import { homeCal, homeView, viewOff } from './addons/music/lib/home';
import { mayCreate } from './lib/pinGate';
import { Ctx, type AppCtx, type View } from './ctx';
import { hourStep, useEventsReserve, useLive, useMedia, useMembers, useNow, useParentMode, useSettings, useStartData } from './hooks';
import { effectiveTheme, loadPrefs, storePrefs, type DevicePrefs } from './lib/prefs';
import { setWantAwake } from './lib/system';
import { toggleMember } from './lib/filter';
import { usageToReport } from './lib/usage';
import { dayKey } from './lib/date';
import { createOverlayStore } from './lib/overlays';
import { useCalNav } from './hooks/calNav';

export function Shell({ me }: { me: User }) {
  const settings = useSettings();
  const members = useMembers();
  const online = useLive();
  useEventsReserve(); // Vorrat für den Ausfall (src/lib/offline.ts)
  const compact = useMedia('(max-width: 760px)');
  const wide = useMedia('(min-width: 1001px)'); // iPad quer: das Schild „Getrennt“ passt neben den Titel, sonst eigene Zeile
  // nur Stunde und Tag zählen (Design „Auto“, Mitternacht): Shell zeichnet einmal pro Stunde statt jede Minute neu
  const hourNow = useNow(60_000, hourStep);

  const [prefs, setPrefsState] = useState<DevicePrefs>(loadPrefs);
  const setPrefs = useCallback(
    (p: Partial<DevicePrefs>) =>
      setPrefsState((cur) => {
        const n = { ...cur, ...p };
        storePrefs(n);
        return n;
      }),
    [],
  );

  const { view, go } = useHashView();
  useStartData(view === 'start');
  const [filter, setFilter] = useState<string[]>([]);
  // Fenster (Termin, Suche, „Mein Tag“ …) mit eigenem Zustand: Öffnen zeichnet nicht die ganze App neu
  const [overlays] = useState(createOverlayStore);
  // Wand-iPad: beim ersten Start die Einrichtungs-Anleitung (Geführter Zugriff, Auto-Sperre, Laden)
  const [kiosk, setKiosk] = useState(() => me.role === 'display' && !kioskSeen(localStorage));
  useSyncReturn(showToast);

  // Startansicht: Geraet > Familie (Standard: Woche Mo–So)
  const s = settings.data;
  const startView: CalView = s?.calendar.defaultView ?? 'week';
  const { nav: cal, setCal, setCalState } = useCalNav(view, startView, prefs.weekFrom === 'today');

  // zuletzt gesehene Ansicht außer Einstellungen: dorthin führt das Zahnrad zurück
  const lastView = useRef<View>(view);
  useEffect(() => {
    if (view !== 'settings') lastView.current = view;
  }, [view]);

  // Design: Geraet > Familie; "Auto" nach Uhrzeit
  useApplyTheme(s ? effectiveTheme(s.theme, hourNow.getHours(), s.autoDark) : null, s?.familyColor ?? '');

  // Startansicht: Kalender, heute, Familien-Ansicht. Logo behält die gewählte Kalenderansicht,
  // Wand-Display nach X Min. ohne Berührung zurück zur eingestellten Startansicht (src/addons/music/lib/home.ts)
  const home = useCallback(
    (keepView: boolean) => {
      overlays.closeAll();
      setFilter([]);
      // Leerlauf: Startseite oder Kalender (Einstellung); Logo/„zurück“: Kalender, solange er an ist
      go(keepView ? homeView(s?.features, 'calendar') : homeView(s?.features, s?.display.idleTarget));
      setCalState((c) => homeCal(c, new Date(), keepView));
    },
    [go, overlays, setCalState, s?.features, s?.display.idleTarget],
  );
  const goHome = useCallback(() => home(true), [home]);
  const backHome = useCallback(() => {
    if (viewFromHash() !== 'settings') home(false);
  }, [home]);
  useIdle(s?.display.idleMinutes ?? 5, backHome);
  // Mitternacht: wer „heute“ ansah, sieht den neuen Tag; Aufgaben und Sterne laden neu
  useDayChange(
    hourNow,
    useCallback((prev: string) => setCalState((c) => ({ ...c, anchor: rollAnchor(c.anchor, prev, new Date()) })), [setCalState]),
  );

  // Bereich abgeschaltet (Funktionen): alte Links/Lesezeichen (#/school, #/vacation …) landen im Kalender
  const off = viewOff(view, s?.features);
  useEffect(() => {
    if (off) go(homeView(s?.features, 'calendar'));
  }, [off, go, s?.features]);
  // Bereich geöffnet ⇒ zählt als benutzt (vier Wochen ohne ⇒ ausgeblendet); Fehler egal, morgen wird erneut gemeldet
  useEffect(() => {
    const f = usageToReport(view, dayKey(new Date()), localStorage);
    if (f) api.usage(f).catch(() => {});
  }, [view]);
  // Übrige Bereiche in Ruhe vorladen – einmal je Start, nicht bei jeder geänderten Einstellung
  const features = useRef(s?.features);
  features.current = s?.features;
  const loaded = !!s;
  useEffect(() => (loaded && features.current ? warmUp(features.current) : undefined), [loaded]);
  // Bildschirm wachhalten nach Geraete-Einstellung (angefordert wird beim naechsten Tippen, siehe lib/system.ts)
  useEffect(() => {
    setWantAwake(prefs.awake);
  }, [prefs.awake]);

  // Wand-iPad: nach Eltern-PIN kurz Eltern-Rechte (Server prüft mit)
  const parent = useParentMode(me.role === 'display');
  const ctx = useMemo<AppCtx | null>(
    () =>
      s && members.data
        ? {
            me,
            members: members.data,
            settings: s,
            prefs,
            setPrefs,
            canManage: me.role !== 'display' || parent.unlocked,
            canCreate: mayCreate(me.role !== 'display' || parent.unlocked, s.wall.kidsCreate),
            isAdmin: me.role === 'admin',
            compact,
            filter,
            toggleFilter: (id) =>
              setFilter((f) =>
                toggleMember(
                  f,
                  id,
                  members.data!.map((m) => m.id),
                ),
              ),
            clearFilter: () => setFilter([]),
            view,
            go,
            goHome,
            toggleSettings: () => go(gearTarget(view, lastView.current)),
            cal,
            setCal,
            openEvent: overlays.openEvent,
            quickAdd: overlays.quickAdd,
            openSearch: overlays.openSearch,
            openKidDay: overlays.openKidDay,
            toast: showToast,
          }
        : null,
    [me, s, members.data, prefs, setPrefs, parent.unlocked, compact, filter, view, go, goHome, cal, setCal, overlays],
  );

  if (!ctx) return settings.isError || members.isError ? <Unreachable /> : <Splash text="Lade …" />;
  const myPerson = ctx.members.find((m) => m.id === me.memberId);

  return (
    <Ctx.Provider value={ctx}>
      <div className={`app${prefs.nav === 'compact' ? ' nav-compact' : ''}`}>
        <Sidebar />
        <main className="main">
          <Header notice={wide && <OfflineChip online={online} />} />
          {!wide && <OfflineChip online={online} />}
          <ReminderBar />
          <AutoHiddenBar />
          <MainBody />
        </main>
      </div>
      <OverlayHost store={overlays} />
      {me.role === 'display' && <PinHost />}
      <ToastHost />
      <EveningDim />
      <QuietScreen />
      {!me.onboardedAt && me.role !== 'display' && myPerson && <Onboarding person={myPerson} />}
      {kiosk && (
        <KioskGuide
          onClose={() => {
            markKioskSeen(localStorage);
            setKiosk(false);
          }}
        />
      )}
    </Ctx.Provider>
  );
}
