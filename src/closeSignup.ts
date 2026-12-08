// Closing an open signup: count whoever signed up, split the total between them, create their charges.
// The same steps run on the schedule (a Lambda) and when the organizer taps "Cerrar ahora", so they live here,
// behind a small store that each side fills in with its own database client.

import { chargeRows, finishSignup, parseVaquita, signupState, todayMx } from './vaquita.ts';

export type CloseCharge = {
  personId: string;
  personName: string;
  tel: string;
  accountId: string;
  concept: string;
  amount: number;
  month: string;
  dueOn: string;
  period: number;
  confirmsPlace: boolean;
};

export type CloseStore = {
  /** People who hold a place in this vaquita (not released, not on a waiting list). */
  members(projectId: string): Promise<{ id: string; name: string; tel: string }[]>;
  /** Ids of the people who already have a charge here, so a retry never charges anyone twice. */
  charged(projectId: string): Promise<Set<string>>;
  addCharge(row: CloseCharge): Promise<void>;
  /** Saves the final vaquita and closes the signup link. */
  save(projectId: string, vaquitaJson: string): Promise<void>;
};

export type CloseResult = 'not-open' | 'not-due' | 'closed' | 'empty' | 'failed';

/**
 * Charges are created first and the vaquita is saved last: if something stops in the middle the list is still
 * "due", the next run finishes the people who are missing, and nobody gets a second charge.
 */
export async function closeSignup(
  project: { id: string; accountId?: string | null; vaquitaJson?: string | null },
  store: CloseStore,
  now: number,
  opts: { force?: boolean } = {},
): Promise<CloseResult> {
  const v = parseVaquita(project.vaquitaJson);
  const state = signupState(v, now);
  if (!v || state === 'none' || state === 'closed') return 'not-open';
  if (state === 'open' && !opts.force) return 'not-due';

  const members = await store.members(project.id);
  const final = finishSignup(v, members.length, now);
  if (!final) return 'failed';
  if (members.length) {
    if (!project.accountId) return 'failed';
    const done = await store.charged(project.id);
    // Each member's rows come from their place in the list, so the last one carries the leftover cents
    // and all the charges together add up to the total. The place is positional, so a retry that skips
    // the members already charged still gives everyone the same amounts.
    const today = todayMx(now);
    for (const [i, m] of members.entries()) {
      if (done.has(m.id)) continue;
      for (const r of chargeRows(final, today, i)) await store.addCharge({ ...r, personId: m.id, personName: m.name, tel: m.tel, accountId: project.accountId });
    }
  }
  await store.save(project.id, JSON.stringify(final));
  return members.length ? 'closed' : 'empty';
}
