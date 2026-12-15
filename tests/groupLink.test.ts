import test from 'node:test';
import assert from 'node:assert/strict';
import { GROUP_DAYS, GROUP_MAX_DAYS, existingGroupLink, groupLinkExpiry, personalLink, vaquitaAccount, type ShareRow } from '../src/groupLink.ts';
import { parseShareRequest, shareLink } from '../src/links.ts';

const NOW = Date.parse('2026-12-05T12:00:00Z');
const TOKEN = 'abcdefghijklmnopqrstuv';
const FN = 'https://fn.example.on.aws/';
const row = (over: Partial<ShareRow> = {}): ShareRow => ({ kind: 'GROUP', projectId: 'p1', token: TOKEN, expiresAt: '2027-01-01T00:00:00Z', ...over });

/** What the share function receives when someone opens the link. */
function opened(link: string) {
  const url = new URL(link);
  const query = Object.fromEntries(url.searchParams);
  return { asked: parseShareRequest(url.pathname, query), who: query.who };
}

test('a friend link reaches the share function in both forms', () => {
  for (const base of [undefined, 'https://app.example']) {
    const group = existingGroupLink([row({ base })], 'p1', NOW, FN);
    const friend = opened(personalLink(group, 'person-aaaa-1111'));
    assert.deepEqual(friend.asked, { token: TOKEN, image: false });
    assert.equal(friend.who, 'person-aaaa-1111');
  }
});

test('an old, foreign or non-group share is not reused', () => {
  const rows = [row({ expiresAt: '2026-12-06T00:00:00Z' }), row({ projectId: 'p2' }), row({ kind: 'PAY' })];
  assert.equal(existingGroupLink(rows, 'p1', NOW, FN), '');
  assert.equal(personalLink('', 'person-aaaa-1111'), '');
});

test('a new vaquita needs an account; cash is only a fallback when it is switched on', () => {
  assert.equal(vaquitaAccount([]), '');
  assert.equal(vaquitaAccount([], true), 'CASH');
  assert.equal(vaquitaAccount([{ id: 'a', codiStatus: 'PENDING' }, { id: 'b', codiStatus: 'ACTIVE' }]), 'b');
  assert.equal(vaquitaAccount([{ id: 'a', codiStatus: 'PENDING' }]), 'a');
});

test('a revoked group link is never handed out again', () => {
  const NOW2 = Date.parse('2026-12-08T12:00:00Z');
  const live = { kind: 'GROUP', projectId: 'p1', token: 't1', base: 'https://x', expiresAt: '2027-01-30T00:00:00Z' };
  assert.notEqual(existingGroupLink([live], 'p1', NOW2, ''), '');
  assert.equal(existingGroupLink([{ ...live, revokedAt: '2026-12-08T11:00:00Z' }], 'p1', NOW2, ''), '');
});

test('the link of a group with a monthly fee lasts the whole cycle plus a month', () => {
  const plan = { id: 'mes', kind: 'MONTHLY' as const, concept: 'Aportación', amount: 130, accountId: 'a', start: '2026-08', months: 10, dueDay: 5 };
  // The cycle ends in May 2027: the link lives until 1 June plus 30 days of grace, whenever it was made.
  const at = (now: string, plans = [plan]) => groupLinkExpiry(plans, Date.parse(now)).slice(0, 10);
  assert.equal(at('2026-08-01T12:00:00Z'), '2027-07-01');
  assert.equal(at('2027-02-10T12:00:00Z'), '2027-07-01');
  // Already in the last month: it still gets the month of grace.
  assert.equal(at('2027-05-20T12:00:00Z'), '2027-07-01');
});

test('a link is never shorter than the usual days, nor longer than the cap, and a vaquita keeps the usual days', () => {
  const plan = { id: 'mes', kind: 'MONTHLY' as const, concept: 'Mensualidad', amount: 130, accountId: 'a', start: '2020-01', months: 3, dueDay: 5 };
  const days = (plans: Parameters<typeof groupLinkExpiry>[0], start: string) => Math.round((Date.parse(groupLinkExpiry(plans, Date.parse(start))) - Date.parse(start)) / 86400000);
  assert.equal(days([plan], '2026-12-05T12:00:00Z'), GROUP_DAYS);
  assert.equal(days([], '2026-12-05T12:00:00Z'), GROUP_DAYS);
  assert.equal(days([{ ...plan, start: '2026-12', months: 24 }], '2026-12-05T12:00:00Z') <= GROUP_MAX_DAYS, true);
});

test('the payment link given on joining reaches the person page, short or long', () => {
  for (const base of ['https://app.example', null]) {
    const link = personalLink(shareLink({ short: !!base, origin: base ?? '', shareUrl: FN, token: TOKEN }), 'person-aaaa-1111');
    const seen = opened(link);
    assert.deepEqual(seen.asked, { token: TOKEN, image: false });
    assert.equal(seen.who, 'person-aaaa-1111');
  }
});
