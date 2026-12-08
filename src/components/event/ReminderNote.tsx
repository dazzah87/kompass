// Erinnerungen aus Google im Termin: „Erinnerung: 30 Min. vorher · 1 Tag vorher“ (ändern nur in Google)
import { Bell } from 'lucide-react';
import type { CalendarEvent } from '../../../shared/types';
import { remindersText } from '../../lib/reminderHints';

export function ReminderNote({ e }: { e: Pick<CalendarEvent, 'reminders' | 'allDay'> }) {
  const text = remindersText(e);
  if (!text) return null;
  return <div className="note ev-reminders"><Bell size={14} /> Erinnerung: {text}</div>;
}
