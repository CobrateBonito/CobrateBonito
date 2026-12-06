// What happens to a charge when a CoDi payment is reported, and when a cash payment is undone.
// Pure functions (no React, no browser or server globals): the app, both server functions and the tests use them.

export type ChargeMoney = {
  status?: string | null;
  via?: string | null;
  amount: number;
  sentAmount?: number | null;
  transactionId?: string | null;
  extraAmount?: number | null;
  extraPaidAt?: string | null;
  extraTx?: string | null;
  paidAt?: string | null;
  cashLog?: (string | null)[] | null;
};

/** Why a cash payment was taken back. */
export type UndoReason = 'MISTAKE' | 'NOT_PAID';

/** One cash payment that was written down and then removed. Entries are only ever added. */
export type CashUndo = { amount: number; cashAt: string | null; undoneAt: string; reason: UndoReason };

export const UNDO_WORDS: Record<UndoReason, string> = {
  MISTAKE: 'Me equivoqué de persona o de cobro',
  NOT_PAID: 'No me dio el dinero',
};

/** The history stored on a charge (one JSON text per entry). Unreadable entries are skipped. */
export function cashHistory(log?: (string | null)[] | null): CashUndo[] {
  const out: CashUndo[] = [];
  for (const line of log ?? []) {
    try {
      const e = JSON.parse(line ?? '') as CashUndo;
      if (e && typeof e.amount === 'number' && typeof e.undoneAt === 'string' && e.reason in UNDO_WORDS) out.push(e);
    } catch { /* not an entry */ }
  }
  return out;
}

/** A CoDi payment as Pey reports it. `amount` and the ids may be missing. */
export type Payment = { transactionId?: string; qrId?: string; amount?: number; paidAt: string };

export type Outcome =
  | { kind: 'same' } // already recorded: change nothing
  | { kind: 'paid'; patch: { status: 'PAID'; via: 'CODI'; paidAt: string; transactionId?: string; amount?: number; correctedAmount?: number } }
  | { kind: 'extra'; patch: { extraAmount: number; extraPaidAt: string; extraTx: string } };

// Pey transaction ids are 26-character ULIDs. A shorter value is a QR id, which cannot tell two payments apart.
const isTransaction = (id?: string | null): id is string => !!id && id.length === 26;

export function applyPayment(c: ChargeMoney, p: Payment): Outcome {
  if (c.status !== 'PAID') {
    // The charge was corrected after a code was sent and no new code was sent since: the code that was paid carries the
    // OLD amount, and that money is already in the account. Record what was really paid and keep the corrected amount.
    const old = c.sentAmount != null && Math.abs(c.sentAmount - c.amount) > 0.005;
    return {
      kind: 'paid',
      patch: {
        status: 'PAID', via: 'CODI', paidAt: p.paidAt,
        ...(p.transactionId ? { transactionId: p.transactionId } : {}),
        ...(old ? { amount: c.sentAmount!, correctedAmount: c.amount } : {}),
      },
    };
  }
  // Already paid. Money that arrives now is a SECOND payment unless it is the same one reported again.
  const key = p.transactionId ?? p.qrId;
  if (!key || key === c.extraTx) return { kind: 'same' };
  if (c.via === 'CODI' && (!isTransaction(p.transactionId) || !isTransaction(c.transactionId) || p.transactionId === c.transactionId)) return { kind: 'same' };
  const amount = p.amount != null && p.amount > 0 ? p.amount : (c.sentAmount ?? c.amount);
  return { kind: 'extra', patch: { extraAmount: amount, extraPaidAt: p.paidAt, extraTx: key } };
}

/**
 * Undo a payment written down as cash. CoDi money cannot be undone. If a CoDi payment also arrived for this charge,
 * undoing the cash leaves the charge paid by CoDi, which is what really happened.
 */
export function undoCash(c: ChargeMoney, reason: UndoReason, now: string = new Date().toISOString()) {
  if (c.status !== 'PAID' || c.via !== 'CASH') return null;
  const entry: CashUndo = { amount: c.amount, cashAt: c.paidAt ?? null, undoneAt: now, reason };
  const cashLog = [...(c.cashLog ?? []).filter((x): x is string => !!x), JSON.stringify(entry)];
  const clear = { extraAmount: null, extraPaidAt: null, extraTx: null, extraSettledAt: null, cashLog };
  if (c.extraAmount != null) {
    return { status: 'PAID' as const, via: 'CODI' as const, amount: c.extraAmount, paidAt: c.extraPaidAt ?? null, transactionId: c.extraTx ?? null, ...clear };
  }
  return { status: 'PENDING' as const, via: null, paidAt: null, ...clear };
}
