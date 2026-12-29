// Startseite als „Tafel“? Am iPad mit Kalender – nicht am iPhone, auch nicht im Querformat (dort passt sie nicht ohne Scrollen).
import { useApp } from '../ctx';
import { useMedia } from './time';

export function useBoard(): boolean {
  const { settings, compact, prefs } = useApp();
  const tall = useMedia('(min-height: 560px)');
  return settings.features.calendar && !compact && tall && prefs.start !== 'compact';
}
