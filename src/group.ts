// A group with a monthly fee (a workshop): it runs from a first to a last month, people join at any time and
// their charges are written by themselves, month after month. The same function is used by the public signup,
// by the scheduled job and by the app, so the three agree on who owes what.
import { monthName } from './model.ts';
import { cycleEnd, type Plan } from './plans.ts';

/** The monthly plan that makes a project a group: the only kind with a day of the month to pay. */
export const groupPlan = (plans: Plan[]): Plan | null => plans.find((p) => p.kind === 'MONTHLY' && !!p.dueDay && !!p.start && !!p.months) ?? null;

const nextMonth = (ym: string): string => {
  const n = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7));
  return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`;
};

/**
 * First month someone pays when they join on `today` (YYYY-MM-DD). Before the cycle starts: its first month.
 * Once it started: the month after, unless they ask to pay the current one in full (`startNow`), or there is
 * no month left after this one. Empty when the cycle is over.
 */
export function firstMonth(plan: Plan, today: string, startNow = false): string {
  const now = today.slice(0, 7);
  const start = plan.start as string;
  const end = cycleEnd(plan);
  if (now < start) return start;
  if (now > end) return '';
  if (startNow) return now;
  const next = nextMonth(now);
  return next > end ? now : next;
}

export type GroupPerson = {
  id: string;
  name: string;
  tel: string;
  status?: string | null;
  /** First month they pay. Empty: worked out from the day they were added. */
  startMonth?: string | null;
  /** ISO time the person was added. */
  joinedAt?: string | null;
  self?: boolean | null;
};

export type GroupCharge = {
  id: string;
  personId: string;
  personName: string;
  tel: string;
  accountId: string;
  concept: string;
  amount: number;
  month: string;
  dueOn: string;
  confirmsPlace: boolean;
};

/** The month a person starts to pay: the one saved, or the one that follows from the day they were added. */
export function startOf(plan: Plan, person: Pick<GroupPerson, 'startMonth' | 'joinedAt'>, today: string): string {
  if (person.startMonth) return person.startMonth < (plan.start as string) ? (plan.start as string) : person.startMonth;
  return firstMonth(plan, (person.joinedAt ?? today).slice(0, 10));
}

/**
 * The charges that should exist by `today` and do not yet: the one-time enrolment, and one per month from the
 * person's first month up to the current one. The id is fixed per person and month, so two writers can never
 * make the same charge twice.
 */
export function missingCharges(
  plans: Plan[],
  people: GroupPerson[],
  existing: { id?: string; personId: string; concept: string; month?: string | null }[],
  today: string,
): GroupCharge[] {
  const monthly = groupPlan(plans);
  if (!monthly) return [];
  const now = today.slice(0, 7);
  const last = now < cycleEnd(monthly) ? now : cycleEnd(monthly);
  const once = plans.find((p) => p.kind === 'ONCE');
  const ids = new Set(existing.map((c) => c.id));
  const has = (personId: string, concept: string, month?: string) =>
    existing.some((c) => c.personId === personId && c.concept === concept && (!month || c.month === month));
  const out: GroupCharge[] = [];
  for (const p of people) {
    // Waiting list, pending and dropped people are not charged; neither is the organizer.
    if ((p.status && p.status !== 'ENROLLED') || p.self) continue;
    const base = { personId: p.id, personName: p.name, tel: p.tel };
    if (once) {
      const id = `g-${p.id}-${once.id}`;
      if (!ids.has(id) && !has(p.id, once.concept)) {
        out.push({ ...base, id, accountId: once.accountId, concept: once.concept, amount: once.amount, month: now, dueOn: today.slice(0, 10), confirmsPlace: true });
      }
    }
    const from = startOf(monthly, p, today);
    if (!from) continue;
    for (let m = from; m <= last; m = nextMonth(m)) {
      const id = `g-${p.id}-${monthly.id}-${m}`;
      if (ids.has(id) || has(p.id, monthly.concept, m)) continue;
      out.push({
        ...base, id, accountId: monthly.accountId, concept: monthly.concept, amount: monthly.amount, month: m,
        dueOn: `${m}-${String(monthly.dueDay).padStart(2, '0')}`, confirmsPlace: !once && m === from,
      });
    }
  }
  return out;
}

/** The voluntary-cooperation plan this charge belongs to, if any: there the monthly fee is only a suggestion. */
export const voluntaryPlan = (plans: Plan[], concept: string): Plan | null =>
  plans.find((p) => p.kind === 'MONTHLY' && p.voluntary === true && p.concept === concept) ?? null;

/**
 * Someone who owes nothing yet (no enrolment, and their first month is still ahead) can pay that first month now
 * to secure their place. This is the charge to write for them: the same id the scheduled job will use later, so
 * nothing is charged twice. Null when something is already written for today.
 */
export function advanceCharge(plans: Plan[], person: GroupPerson, today: string): GroupCharge | null {
  const monthly = groupPlan(plans);
  if (!monthly || person.self || (person.status && person.status !== 'ENROLLED') || plans.some((p) => p.kind === 'ONCE')) return null;
  const from = startOf(monthly, person, today);
  if (!from || from <= today.slice(0, 7)) return null;
  return {
    id: `g-${person.id}-${monthly.id}-${from}`, personId: person.id, personName: person.name, tel: person.tel,
    accountId: monthly.accountId, concept: monthly.concept, amount: monthly.amount, month: from,
    dueOn: `${from}-${String(monthly.dueDay).padStart(2, '0')}`, confirmsPlace: true,
  };
}

/** What a person can pay right after joining: the earliest charge written for them, named for the signup page. */
export function firstPayment(plans: Plan[], charges: { concept: string; amount: number; month?: string | null; dueOn?: string | null }[]): { what: string; amount: number; voluntary: boolean } | null {
  const first = [...charges].sort((a, b) => (a.dueOn ?? a.month ?? '').localeCompare(b.dueOn ?? b.month ?? ''))[0];
  if (!first) return null;
  const monthly = plans.some((p) => p.kind === 'MONTHLY' && p.concept === first.concept);
  return {
    what: monthly && first.month ? `${first.concept} de ${monthName(first.month).toLowerCase()}` : first.concept,
    amount: first.amount,
    voluntary: !!voluntaryPlan(plans, first.concept),
  };
}

/** Dada de baja from a group while still owing: the WhatsApp stays, to remind them of the debt. */
export const keepsPhone = (plans: Plan[], charges: { personId: string; status?: string | null }[], personId: string): boolean =>
  !!groupPlan(plans) && charges.some((c) => c.personId === personId && c.status !== 'PAID');

/** Who still owes something up to this month, the oldest debt first. Someone dado de baja is included. */
export function owing<P extends { id: string; name: string; self?: boolean | null }, C extends { personId: string; status?: string | null; month?: string | null; amount: number }>(
  people: P[], charges: C[], today: string,
): { person: P; charges: C[]; total: number }[] {
  const month = today.slice(0, 7);
  return people
    .filter((p) => !p.self)
    .map((person) => {
      const due = charges
        .filter((c) => c.personId === person.id && c.status !== 'PAID' && (c.month ?? '') <= month)
        .sort((a, b) => (a.month ?? '').localeCompare(b.month ?? ''));
      return { person, charges: due, total: due.reduce((n, c) => n + c.amount, 0) };
    })
    .filter((r) => r.charges.length)
    .sort((a, b) => (a.charges[0].month ?? '').localeCompare(b.charges[0].month ?? '') || a.person.name.localeCompare(b.person.name, 'es'));
}

/** The reminder for one person. `what` names each unpaid charge; the link may be empty. */
export function groupReminder(name: string, group: string, amount: string, what: string[], link: string, voluntary = false): string {
  if (voluntary) return `Hola, ${name.trim().split(/\s+/)[0]}. Aún no registramos tu aportación de ${group}: ${what.join(', ')}. Lo sugerido es ${amount}, pero aportas lo que quieras. ${link}`.trim();
  return `Hola, ${name.trim().split(/\s+/)[0]}. Te falta pagar ${amount} de ${group}: ${what.join(', ')}. ${link}`.trim();
}

/**
 * The charge a keychain tap opens straight away: the only thing this person has to pay in a group. Empty when
 * there is nothing, more than one thing, or a month that is not written yet (then her page shows the choice).
 */
export function tapCharge(plans: Plan[], person: GroupPerson, charges: { id: string; personId: string; concept: string; month?: string | null; status?: string | null }[], today: string): string {
  if (!groupPlan(plans)) return '';
  const due = charges.filter((c) => c.personId === person.id && c.status !== 'PAID');
  return due.length === 1 && !missingCharges(plans, [person], charges, today).length ? due[0].id : '';
}

/** The number that gets the bank request: someone who pays from another number registered it for CoDi. */
export function codiNumber(p: { tel: string; helpers?: string[] | null; sendTo?: string | null }): string {
  const helpers = p.helpers ?? [];
  return p.sendTo && helpers.includes(p.sendTo) ? p.sendTo : helpers[0] ?? p.tel;
}
