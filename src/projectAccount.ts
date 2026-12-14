// A project can be set up while its receiving account is still under review: people and amounts are saved,
// and nothing can be collected until the account is active. Pure functions, shared by the screens and the tests.
import { CASH_ONLY, type Acc, type Chg, type Proj } from './model.ts';
import type { Plan } from './plans.ts';

const active = (a: { codiStatus?: string | null }) => a.codiStatus === 'ACTIVE';

/** The account a new project is tied to: an active one; else one under review; else any saved one. */
export function accountForNewProject<T extends { peyId?: string | null; codiStatus?: string | null }>(accounts: T[]): T | undefined {
  return accounts.find(active)
    ?? accounts.find((a) => a.peyId && a.codiStatus !== 'ERROR')
    ?? accounts.find((a) => a.codiStatus !== 'ERROR')
    ?? accounts[0];
}

/** Ids this project would send money to that cannot receive it yet (still in review, in error or deleted). */
function blockedIds(project: Pick<Proj, 'accountId' | 'plans'>, accounts: Acc[]): string[] {
  const used = [project.accountId, ...project.plans.map((p) => p.accountId)];
  return [...new Set(used.filter((id): id is string => !!id && id !== CASH_ONLY && !accounts.some((a) => a.id === id && active(a))))];
}

/** True when the project cannot collect by CoDi yet. A project with no account saved uses whichever is active. */
export function cannotCollect(project: Pick<Proj, 'accountId' | 'plans'>, accounts: Acc[]): boolean {
  if (project.accountId || project.plans.length) return blockedIds(project, accounts).length > 0;
  return !accounts.some(active);
}

/**
 * What changes to send a project's money to another account. Only charges that are neither paid nor sent to Pey move:
 * a code or request already out keeps pointing where it was made.
 */
export function moveToAccount(project: Pick<Proj, 'accountId' | 'plans'>, charges: Chg[], accounts: Acc[], to: string): { accountId: string; plans: Plan[]; chargeIds: string[] } {
  const from = blockedIds(project, accounts);
  return {
    accountId: to,
    plans: project.plans.map((p) => (from.includes(p.accountId) ? { ...p, accountId: to } : p)),
    chargeIds: charges.filter((c) => from.includes(c.accountId) && c.status !== 'PAID' && !c.transactionId).map((c) => c.id),
  };
}
