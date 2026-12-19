// Ortszeit für iCal: Wandzeit und Zeitzonen-Block (VTIMEZONE).

/** Wandzeit in der Zeitzone, z. B. 20261204T090000 */
export function wallTime(iso: string, tz: string): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date(iso))
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}${p.month}${p.day}T${p.hour}${p.minute}${p.second}`;
}

/** Zeitzonen-Definition nach EU-Regel (letzter So im Maerz/Oktober). Fuer Zonen ohne Sommerzeit nur STANDARD. */
export function vtimezone(tz: string, year: number): string[] {
  const off = (m: number) => {
    const name =
      new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' })
        .formatToParts(new Date(Date.UTC(year, m, 15)))
        .find((x) => x.type === 'timeZoneName')?.value ?? 'GMT';
    const v = name.replace('GMT', '') || '+00:00';
    return v.replace(':', '');
  };
  const winter = off(0);
  const summer = off(6);
  if (winter === summer)
    return [
      'BEGIN:VTIMEZONE',
      `TZID:${tz}`,
      'BEGIN:STANDARD',
      'DTSTART:19700101T000000',
      `TZOFFSETFROM:${winter}`,
      `TZOFFSETTO:${winter}`,
      'END:STANDARD',
      'END:VTIMEZONE',
    ];
  return [
    'BEGIN:VTIMEZONE',
    `TZID:${tz}`,
    'BEGIN:DAYLIGHT',
    'DTSTART:19700329T020000',
    `TZOFFSETFROM:${winter}`,
    `TZOFFSETTO:${summer}`,
    'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
    'END:DAYLIGHT',
    'BEGIN:STANDARD',
    'DTSTART:19701025T030000',
    `TZOFFSETFROM:${summer}`,
    `TZOFFSETTO:${winter}`,
    'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
    'END:STANDARD',
    'END:VTIMEZONE',
  ];
}
