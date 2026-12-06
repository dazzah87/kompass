import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { registerSW } from 'virtual:pwa-register';
import { ApiError } from './api';
import App from './App';
import { ErrorBoundary, reportCrash } from './components/ErrorBoundary';
import { keepOffline } from './lib/offline';
// Reihenfolge wichtig: Themes zuerst, iPhone-Anpassungen (in layout.css) nach den Komponenten
import './styles/theme.css';
import './styles/components.css';
import './styles/calendar.css';
import './styles/layout.css';
import './styles/school.css';
import './styles/vacation.css';
import './styles/family.css';

const qc: QueryClient = new QueryClient({
  queryCache: new QueryCache({
    // Sitzung abgelaufen -> Login erneut pruefen
    onError: (e) => { if (e instanceof ApiError && e.status === 401) void qc.invalidateQueries({ queryKey: ['auth'] }); },
  }),
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true, networkMode: 'always' } },
});

registerSW({ immediate: true });
// Letzter Stand: sofort zeigen (auch wenn der Kompass-Rechner gerade nicht erreichbar ist), dann neu laden
keepOffline(qc);
// Fehler außerhalb der Anzeige (z. B. in Zeitgebern) nur melden – die Fehlergrenze fängt die Anzeige ab
window.addEventListener('error', (e) => reportCrash(e.error ?? e.message, 'global'));
window.addEventListener('unhandledrejection', (e) => { if (!(e.reason instanceof ApiError) && !(e.reason instanceof TypeError)) reportCrash(e.reason, 'global'); });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <ErrorBoundary area="app">
        <App />
      </ErrorBoundary>
    </QueryClientProvider>
  </StrictMode>,
);
