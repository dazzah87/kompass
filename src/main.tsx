import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { registerSW } from 'virtual:pwa-register';
import { ApiError } from './api';
import App from './App';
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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
