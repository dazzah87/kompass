// Erinnerungen im Termin: „Erinnerung: 30 Min. vorher · 1 Tag vorher“ – aus Google (ändern nur dort) oder die eigene Wahl unter „Mehr“
import { Bell } from 'lucide-react';
import type { CalendarEvent } from '../../../shared/types';
import { remindersText } from '../../lib/reminderHints';

export function ReminderNote({ e }: { e: Pick<CalendarEvent, 'reminders' | 'allDay'> }) {
  const text = remindersText(e);
  if (!text) return null;
  return (
    <div className="note ev-reminders">
      <Bell size={14} /> Erinnerung: {text}
    </div>
  );
}
