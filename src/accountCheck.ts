// When to ask Pey again whether a newly registered bank account is active. Most are ready within minutes, so it starts
// fast and slows down: every minute for the first 3 minutes, every 5 minutes for the next 15, every hour for the next
// day, then once a day for up to 30 days: Pey announces 5 business days, but some registrations take longer.
// Pure functions: the schedule, the screens, the webhook and the tests share them.

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** How long the automatic checks go on. */
const WATCH_DAYS = 30;
/** The business days Pey says a registration can take. */
const EXPECTED_BUSINESS_DAYS = 5;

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
  return age <= WATCH_DAYS * DAY ? DAY : null;
}

/** True when it is time to check this account again. `lastChecked` is null when it never was. */
export function checkDue(registeredAt: number, lastChecked: number | null, now: number): boolean {
  const gap = checkGap(registeredAt, now);
  if (gap == null) return false;
  return lastChecked == null || now - lastChecked >= gap - SLACK;
}

/** Where a registration that is not finished stands: within the usual time, past it, or no longer checked by itself. */
export function waitStage(registeredAt: string | null | undefined, now: number): 'normal' | 'late' | 'stopped' {
  const at = Date.parse(registeredAt ?? '');
  if (!Number.isFinite(at)) return 'normal';
  if (checkGap(at, now) == null) return 'stopped';
  return businessDaysBetween(at, now) > EXPECTED_BUSINESS_DAYS ? 'late' : 'normal';
}

export function waitWords(registeredAt: string | null | undefined, now: number): string {
  const stage = waitStage(registeredAt, now);
  if (stage === 'late') return 'Ya pasaron más de 5 días hábiles, que es lo normal. La seguimos revisando una vez al día. Pregunta en tu banco si la cuenta tiene CoDi habilitado.';
  if (stage === 'stopped') return 'Lleva más de 30 días sin activarse y ya no la revisamos sola. Pregunta en tu banco si la cuenta tiene CoDi habilitado.';
  return 'Casi siempre tarda unos minutos, pero puede tardar hasta 5 días hábiles en activarse. Seguimos revisando por ti.';
}

/** Which saved accounts a «bank account is active» notice from Pey is about. The CLABE must match too: the Pey id in a record can be edited by its owner. */
export function accountsToActivate<T extends { peyId?: string | null; clabe: string; codiStatus?: string | null }>(accounts: T[], bankAccountId: string | undefined, clabe: string | undefined): T[] {
  if (!bankAccountId || !clabe) return [];
  return accounts.filter((a) => a.peyId === bankAccountId && a.clabe === clabe && a.codiStatus !== 'ACTIVE');
}
