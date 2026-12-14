import test from 'node:test';
import assert from 'node:assert/strict';
import { accountForNewProject, cannotCollect, moveToAccount } from '../src/projectAccount.ts';

const acc = (id: string, codiStatus: string | null, peyId: string | null = null) => ({ id, alias: id, legalName: id, clabe: '000', codiStatus, peyId }) as any;
const plan = (accountId: string) => ({ id: 'm', kind: 'MONTHLY', concept: 'Taller', amount: 100, accountId }) as any;
const charge = (id: string, accountId: string, extra = {}) => ({ id, accountId, status: 'PENDING', ...extra }) as any;

test('a new project takes the active account, else one under review, else what there is', () => {
  assert.equal(accountForNewProject([acc('a', 'PENDING', 'p'), acc('b', 'ACTIVE', 'q')])?.id, 'b');
  assert.equal(accountForNewProject([acc('e', 'ERROR', 'p'), acc('n', null), acc('w', 'PROCESSING', 'q')])?.id, 'w');
  assert.equal(accountForNewProject([acc('e', 'ERROR', 'p'), acc('n', null)])?.id, 'n');
  assert.equal(accountForNewProject([acc('e', 'ERROR', 'p')])?.id, 'e');
  assert.equal(accountForNewProject([]), undefined);
});

test('a project cannot collect while its account is not active, even if another one is', () => {
  const accounts = [acc('w', 'PENDING', 'p'), acc('ok', 'ACTIVE', 'q')];
  assert.equal(cannotCollect({ accountId: 'w', plans: [] }, accounts), true);
  assert.equal(cannotCollect({ accountId: 'gone', plans: [] }, accounts), true);
  assert.equal(cannotCollect({ accountId: 'ok', plans: [plan('ok')] }, accounts), false);
  assert.equal(cannotCollect({ accountId: 'CASH', plans: [plan('CASH')] }, accounts), false);
  assert.equal(cannotCollect({ accountId: null, plans: [] }, accounts), false);
  assert.equal(cannotCollect({ accountId: null, plans: [] }, [accounts[0]]), true);
});

test('moving a project only touches what has not been paid or sent', () => {
  const accounts = [acc('w', 'PENDING', 'p'), acc('ok', 'ACTIVE', 'q')];
  const charges = [charge('1', 'w'), charge('2', 'w', { status: 'PAID' }), charge('3', 'w', { transactionId: 't' }), charge('4', 'CASH')];
  const moved = moveToAccount({ accountId: 'w', plans: [plan('w'), plan('CASH')] }, charges, accounts, 'ok');
  assert.equal(moved.accountId, 'ok');
  assert.deepEqual(moved.plans.map((p) => p.accountId), ['ok', 'CASH']);
  assert.deepEqual(moved.chargeIds, ['1']);
});
