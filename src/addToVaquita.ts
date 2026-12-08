// Adding someone by hand to a vaquita that already has its people. When the vaquita is a total split between
// people, the amount of everyone changes, so it is only allowed while nobody has paid and no payment code is
// still valid (the same rule that locks a charge from being corrected). Pure functions: the screens and the tests share them.

import { chargeLock } from './chargeEdit.ts';
import { MAX_HEADS, buildVaquita, chargeRows, installments, signupState, todayMx, type Vaquita } from './vaquita.ts';

export type VaquitaCharge = {
  id: string;
  personId: string;
  period?: number | null;
  amount: number;
  status?: string | null;
  transactionId?: string | null;
  sentAt?: string | null;
  updatedAt?: string | null;
};

export type AddPlan =
  | {
    ok: true;
    /** The vaquita with one more person; null when this is not a vaquita. */
    vaquita: Vaquita | null;
    /** New amounts for the charges that already exist. */
    changes: { id: string; amount: number }[];
    /** The charges of the new person. */
    rows: ReturnType<typeof chargeRows>;
    /** Charges whose payment code is still valid but whose amount changes: the code must be replaced. Only with `force`. */
    resetCodes: string[];
  }
  | { ok: false; reason: 'paid' | 'sent' | 'full' | 'cannot'; until?: Date; /** How many charges have a code still valid. */ count?: number };

/** `enrolled`: how many people already hold a place, before this one. */
export function planAddPerson(
  v: Vaquita | null, charges: VaquitaCharge[], now: number, enrolled = v?.heads ?? 0,
  /** The organizer accepted the risk of recalculating while payment codes are still valid. */
  opts: { force?: boolean } = {},
): AddPlan {
  if (!v) return { ok: true, vaquita: null, changes: [], rows: [], resetCodes: [] };
  // While the list is open (or its time just ended) nobody has charges yet: the person is counted when it closes.
  const state = signupState(v, now);
  if (state === 'open' || state === 'due') return { ok: true, vaquita: v, changes: [], rows: [], resetCodes: [] };

  // A vaquita made for N people with places still free: the new person takes one, and nobody's amount changes.
  // Their place in the list decides their share: the last free place carries the leftover cents.
  if (enrolled < v.heads) return { ok: true, vaquita: v, changes: [], rows: chargeRows(v, todayMx(now), enrolled), resetCodes: [] };

  const heads = v.heads + 1;
  if (heads > MAX_HEADS) return { ok: false, reason: 'full' };

  // A total changes everyone's amount; a fixed amount per person does not.
  let liveIds = new Set<string>();
  if (v.total) {
    if (charges.some((c) => c.status === 'PAID')) return { ok: false, reason: 'paid' };
    // A code still valid would keep asking for the old amount (and a payment made with it would not match).
    // That is the organizer's call: without `force` this stops and says how many there are.
    const live = charges.flatMap((c) => {
      const lock = chargeLock(c, new Date(now));
      return lock.kind === 'sent' ? [{ id: c.id, until: lock.until }] : [];
    });
    if (live.length && !opts.force) {
      const until = live.reduce((a, b) => (a.until > b.until ? a : b)).until;
      return { ok: false, reason: 'sent', until, count: live.length };
    }
    liveIds = new Set(live.map((x) => x.id));
  }

  const built = buildVaquita({
    name: v.name, heads, mode: v.mode, total: v.total, each: v.each, cadence: v.cadence, periods: v.periods, start: v.start,
  }, todayMx(now), { allowPastStart: true });
  if (!built.ok) return { ok: false, reason: 'cannot' };
  const next: Vaquita = { ...built.vaquita, signupUntil: v.signupUntil, closedAt: v.closedAt };

  const amounts = installments(next);
  const changes = v.total
    ? charges
      .map((c) => ({ id: c.id, amount: amounts[(c.period ?? 1) - 1] ?? c.amount, was: c.amount }))
      .filter((c) => Math.abs(c.amount - c.was) > 0.004)
      .map(({ id, amount }) => ({ id, amount }))
    : [];
  // The new person takes the last place, so their rows carry the leftover cents.
  return { ok: true, vaquita: next, changes, rows: chargeRows(next, todayMx(now), enrolled), resetCodes: changes.filter((c) => liveIds.has(c.id)).map((c) => c.id) };
}

/** What to tell the organizer when adding is not possible. */
export function whyNotAdd(plan: Extract<AddPlan, { ok: false }>, untilWords: (d: Date) => string): string {
  if (plan.reason === 'paid') return 'Ya hay pagos en esta vaquita, así que el reparto ya no se puede cambiar. Solo se puede sumar a alguien antes de que alguien pague.';
  if (plan.reason === 'sent') return `Mientras guardabas se mandó un código de cobro que sigue vigente hasta ${plan.until ? untilWords(plan.until) : 'mañana'}. Vuelve a intentarlo.`;
  if (plan.reason === 'full') return 'Esta vaquita ya tiene el máximo de personas.';
  return 'No se pudo recalcular el reparto con una persona más.';
}

/** The warning shown before recalculating while payment codes are still valid. */
export function sentWarning(count: number): string {
  const who = count === 1 ? 'Hay 1 cobro con un código de pago vigente' : `Hay ${count} cobros con un código de pago vigente`;
  return `${who}. Si recalculas, esos códigos se reemplazan por unos nuevos con el monto actualizado, y quien los vuelva a abrir verá el monto nuevo. ` +
    'Pero quien ya tenga abierto el código anterior y pague con él, pagará el monto anterior: ese pago puede no quedar ligado a su cobro y tendrías que revisarlo en Pey; ' +
    'y si además paga con el código nuevo, habría un pago doble. Avisa a todos que usen solo el enlace nuevo.';
}
