// When to ask Pey again whether a newly registered bank account is active. Most are ready within minutes, so it starts
// fast and slows down: every minute for the first 3 minutes, every 5 minutes for the next 15, every hour for the next
// day, then once a day until the 5 business days Pey can take are over. Pure functions: the schedule and the tests share them.

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** The scheduler wakes up once a minute and never lands exactly on time, so a check a few seconds early still counts. */
const SLACK = 15_000;

/** Weekdays (Monday to Friday) that have gone by between two moments, in Mexico City time. Holidays are not counted. */
export function businessDaysBetween(from: number, to: number): number {
  const day = (t: number) => new Date(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(t) + 'T12:00:00Z');
  let n = 0;
  for (let d = day(from).getTime() + DAY; d <= day(to).getTime(); d += DAY) {
    const dow = new Date(d).getUTCDay();
    if (dow !== 0 && dow !== 6) n++;
  }
  return n;
}

/** The wait between checks for an account registered at `registeredAt`, or null when automatic checks are over. */
export function checkGap(registeredAt: number, now: number): number | null {
  const age = now - registeredAt;
  if (age < 3 * MIN) return MIN;
  if (age < 18 * MIN) return 5 * MIN;
  if (age < 18 * MIN + DAY) return HOUR;
  return businessDaysBetween(registeredAt, now) <= 5 ? DAY : null;
}

/** True when it is time to check this account again. `lastChecked` is null when it never was. */
export function checkDue(registeredAt: number, lastChecked: number | null, now: number): boolean {
  const gap = checkGap(registeredAt, now);
  if (gap == null) return false;
  return lastChecked == null || now - lastChecked >= gap - SLACK;
}

/** After this many manual taps on "Revisar", it is worth telling the person that it can take days. */
export const MANUAL_CHECKS_BEFORE_NOTICE = 3;
