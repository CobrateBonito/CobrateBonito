import test from 'node:test';
import assert from 'node:assert/strict';
import { existingGroupLink, personalLink, vaquitaAccount, type ShareRow } from '../src/groupLink.ts';
import { parseShareRequest } from '../src/links.ts';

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
