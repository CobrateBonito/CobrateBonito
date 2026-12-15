// The link of a vaquita: one public page with who has paid, and from it each friend's own payment notice.
// Pure helpers, so the tests can use them without a server.

import { shareLink } from './links.ts';
import { CASH_ENABLED } from './features.ts';
import { groupPlan } from './group.ts';
import { cycleEnd, type Plan } from './plans.ts';
import { CASH_ONLY } from './model.ts';

/** How long a group link lives, and how close to its end we stop handing it out. */
export const GROUP_DAYS = 30;
/** A group with a monthly fee keeps its link until this many days after its last month, for whoever pays late. */
export const GROUP_GRACE_DAYS = 30;
/** Never longer than this, whatever the cycle says. */
export const GROUP_MAX_DAYS = 800;

/**
 * When the group link dies. A group with a monthly fee: the whole cycle plus a month of grace, so a link sent on
 * the first day still works on the last. Anything else (a vaquita): `GROUP_DAYS` from now.
 */
export function groupLinkExpiry(plans: Plan[], now: number): string {
  const group = groupPlan(plans);
  let days = GROUP_DAYS;
  if (group) {
    const end = cycleEnd(group); // last month, YYYY-MM
    const after = Date.UTC(Number(end.slice(0, 4)), Number(end.slice(5, 7)), 1); // first day of the month after it
    days = Math.min(GROUP_MAX_DAYS, Math.max(GROUP_DAYS, Math.ceil((after - now) / 86400000) + GROUP_GRACE_DAYS));
  }
  return new Date(now + days * 86400000).toISOString();
}

export const GROUP_MARGIN_MS = 3 * 24 * 60 * 60 * 1000;

export type ShareRow = {
  kind?: string | null;
  projectId?: string | null;
  token: string;
  base?: string | null;
  expiresAt: string;
  revokedAt?: string | null;
};

/** The link already made for this vaquita, if it has life left. Friends keep getting the same one. */
export function existingGroupLink(rows: ShareRow[], projectId: string, now: number, shareUrl: string): string {
  const row = rows
    .filter((r) => r.kind === 'GROUP' && !r.revokedAt && r.projectId === projectId && Date.parse(r.expiresAt) > now + GROUP_MARGIN_MS)
    .filter((r) => !!r.base || !!shareUrl)
    .sort((a, b) => b.expiresAt.localeCompare(a.expiresAt))[0];
  return row ? shareLink({ short: !!row.base, origin: row.base ?? '', shareUrl, token: row.token }) : '';
}

/** One friend's own payment notice, from the group link (short or long form). */
export function personalLink(groupLink: string, personId: string): string {
  if (!groupLink) return '';
  return `${groupLink}${groupLink.includes('?') ? '&' : '?'}who=${encodeURIComponent(personId)}`;
}

/**
 * Where a new vaquita's money goes: an account with CoDi active, else one still waiting for Pey.
 * Empty when there is none: a vaquita cannot charge without an account (unless cash is switched back on).
 */
export function vaquitaAccount(accounts: { id: string; codiStatus?: string | null }[], cash = CASH_ENABLED): string {
  return (accounts.find((a) => a.codiStatus === 'ACTIVE') ?? accounts[0])?.id ?? (cash ? CASH_ONLY : '');
}
