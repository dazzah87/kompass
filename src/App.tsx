import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import { LoginScreen, SetupScreen } from './components/lazy';
import { Splash, Unreachable } from './components/Splash';
import { Shell } from './Shell';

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
  // nur ohne gemerkten Stand: sonst zeigt die App den letzten Stand (Hinweis oben, src/components/header/OfflineChip.tsx)
  if (auth.isError && !auth.data) return <Unreachable />;
  if (auth.data.setupRequired) return <SetupScreen />;
  if (!auth.data.user) return <LoginScreen />;
  return <Shell me={auth.data.user} />;
}
