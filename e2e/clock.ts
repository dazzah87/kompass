// Uhr der Browser-Tests (scripts/testClock.ts): `now()` statt `new Date()`, damit kein Test an Uhrzeit oder Datum des Laufs hängt.
// Nur im Testlauf (Node). Im Browser – also in page.evaluate – zeigt `new Date()` dieselbe Zeit schon von selbst (helpers.ts).
import { TestDate } from '../scripts/testClock.ts';

export const now = (): Date => new TestDate();
