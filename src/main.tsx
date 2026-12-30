import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { registerSW } from 'virtual:pwa-register';
import { ApiError } from './api';
import App from './App';
import { StartView } from './components/lazy';
import { viewFromHash } from './hooks/route';
import { ErrorBoundary, reportCrash } from './components/ErrorBoundary';
import { keepPageInPlace } from './lib/pageReset';
import { keepOffline } from './lib/offline';
import { isBusy, isNetworkError, RELOAD_RETRY_MS, reloadNow, UPDATE_CHECK_MS, updateWantedAt } from './lib/swUpdate';
import { mutationErrorText } from './lib/mutationErrors';
import { showToast } from './appHooks';
// Reihenfolge wichtig: Themes zuerst, iPhone-Anpassungen (in layout.css) nach den Komponenten
import './styles/theme.css';
import './styles/motion.css';
import './styles/components.css';
import './styles/forms.css';
import './styles/settings.css';
import './styles/kidday.css';
import './styles/views.css';
import './styles/calendar.css';
import './styles/layout.css';
import './styles/header-one-row.css';
import './styles/school.css';
import './styles/vacation.css';
import './styles/vacation-away.css';
import './styles/vacation-leave.css';
import './styles/family.css';
import './styles/contacts.css';
import './styles/touch.css'; // Tippflächen-Regeln gelten für alle Bereiche
import './styles/utils.css'; // zuletzt: Hilfsklassen statt Inline-Styles
import './styles/scroll-hint.css'; // Weiterscroll-Hinweis überall
import { startScrollHints } from './lib/scrollHintWatch';
startScrollHints();
keepPageInPlace();

const qc: QueryClient = new QueryClient({
  queryCache: new QueryCache({
    // Sitzung abgelaufen -> Login erneut pruefen
    onError: (e) => {
      if (e instanceof ApiError && e.status === 401) void qc.invalidateQueries({ queryKey: ['auth'] });
    },
  }),
  // Änderung fehlgeschlagen ⇒ Hinweis unten, außer die Stelle zeigt den Fehler selbst (src/lib/mutationErrors.ts)
  mutationCache: new MutationCache({
    onError: (e, _vars, _ctx, mutation) => {
      const text = mutationErrorText(e, mutation.meta);
      if (text) showToast({ text });
    },
  }),
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true, networkMode: 'always' } },
});

// Neue Version: stündlich nachsehen (das Wand-iPad lädt sonst nie neu) und erst in einer Ruhepause neu laden
const loadedAt = Date.now();
let lastInput = loadedAt;
for (const t of ['pointerdown', 'keydown'] as const)
  addEventListener(
    t,
    () => {
      lastInput = Date.now();
    },
    { capture: true, passive: true },
  );
const reloadWhenIdle = () =>
  reloadNow(Date.now(), lastInput, isBusy(document), loadedAt, updateWantedAt())
    ? location.reload()
    : setTimeout(reloadWhenIdle, RELOAD_RETRY_MS);
registerSW({
  immediate: true,
  onRegisteredSW: (_url, r) => {
    if (r)
      setInterval(() => {
        r.update().catch(() => undefined);
      }, UPDATE_CHECK_MS);
  },
  onNeedReload: reloadWhenIdle,
});
// Letzter Stand: sofort zeigen (auch wenn der Kompass-Rechner gerade nicht erreichbar ist), dann neu laden
keepOffline(qc);
// Fehler außerhalb der Anzeige (z. B. in Zeitgebern) nur melden – die Fehlergrenze fängt die Anzeige ab
window.addEventListener('error', (e) => reportCrash(e.error ?? e.message, 'global'));
window.addEventListener('unhandledrejection', (e) => {
  if (!(e.reason instanceof ApiError) && !isNetworkError(e.reason)) reportCrash(e.reason, 'global');
});

// Startseite: ihren Teil neben Anmeldung und Einstellungen her holen, nicht erst danach
if (viewFromHash() === 'start') void StartView.preload();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <ErrorBoundary area="app">
        <App />
      </ErrorBoundary>
    </QueryClientProvider>
  </StrictMode>,
);
