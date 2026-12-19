// Termin antippen: Feiertage/Geburtstage/fremde Termine nur ansehen, sonst bearbeiten (EventEditor).
import type { CalendarEvent } from '../../../shared/types';
import { useApp, type EventDraft } from '../../ctx';
import { useSyncAccounts } from '../../hooks';
import { EventDetails } from './EventDetails';
import { EventEditor } from './EventEditor';

const isEvent = (x: CalendarEvent | EventDraft): x is CalendarEvent => 'id' in x;

export function EventModal({ src, onClose }: { src: CalendarEvent | EventDraft; onClose: () => void }) {
  const existing = isEvent(src) ? src : null;
  const { canManage } = useApp();
  const accounts = useSyncAccounts();
  if (existing?.origin === 'holiday')
    return (
      <EventDetails
        e={existing}
        onClose={onClose}
        note={`${existing.calendarName} · Quelle: openholidaysapi.org (Einstellungen → Kalender)`}
      />
    );
  if (existing?.origin === 'birthday')
    return <EventDetails e={existing} onClose={onClose} note="Geburtstag – Datum ändern unter Einstellungen → Familie → Person." />;
  if (existing && !existing.local && !existing.remote) return <EventDetails e={existing} onClose={onClose} />;
  if (existing?.remote && !canManage)
    return (
      <EventDetails
        e={existing}
        onClose={onClose}
        note={`Aus „${existing.calendarName}“ – ändern können nur Eltern (am Handy oder hier mit Eltern-Login).`}
      />
    );
  const remote = existing?.remote;
  const acc = remote && accounts.data?.find((a) => a.id === remote.accountId);
  if (existing && remote?.recurring && acc?.provider === 'caldav') {
    return <EventDetails e={existing} onClose={onClose} note="Serien aus iCloud bitte in der Kalender-App am iPhone oder Mac ändern." />;
  }
  return <EventEditor existing={existing} src={src} onClose={onClose} />;
}
