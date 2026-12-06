import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPayment, cashHistory, undoCash } from '../src/payments.ts';
import { listAll } from '../src/listAll.ts';

const T1 = '01AAAAAAAAAAAAAAAAAAAAAAA1';
const T2 = '01AAAAAAAAAAAAAAAAAAAAAAA2';
const at = '2026-12-03T10:00:00.000Z';
const pending = { status: 'PENDING', amount: 130, sentAmount: 130, transactionId: 'IDC123' };
const cash = { ...pending, status: 'PAID', via: 'CASH' };
const codi = { ...pending, status: 'PAID', via: 'CODI', transactionId: T1 };

test('a pending charge is marked paid by CoDi', () => {
  assert.deepEqual(applyPayment(pending, { transactionId: T1, paidAt: at }), { kind: 'paid', patch: { status: 'PAID', via: 'CODI', paidAt: at, transactionId: T1 } });
});

test('paying an old code records what was really paid', () => {
  const r = applyPayment({ ...pending, amount: 100 }, { transactionId: T1, paidAt: at });
  assert.equal(r.kind === 'paid' && r.patch.amount, 130);
  assert.equal(r.kind === 'paid' && r.patch.correctedAmount, 100);
});

test('CoDi money after cash is kept as a second payment, once', () => {
  const r = applyPayment(cash, { transactionId: T1, amount: 130, paidAt: at });
  assert.deepEqual(r, { kind: 'extra', patch: { extraAmount: 130, extraPaidAt: at, extraTx: T1 } });
  assert.equal(applyPayment({ ...cash, extraTx: T1 }, { transactionId: T1, paidAt: at }).kind, 'same');
});

test('a QR payment without transaction id after cash is still seen', () => {
  assert.equal(applyPayment(cash, { qrId: 'IDC123', paidAt: at }).kind, 'extra');
});

test('the same CoDi payment reported again changes nothing', () => {
  assert.equal(applyPayment(codi, { transactionId: T1, paidAt: at }).kind, 'same');
  assert.equal(applyPayment(codi, { paidAt: at }).kind, 'same');
  // Recorded earlier with only the QR id: it cannot be told apart, so it is not called a second payment.
  assert.equal(applyPayment({ ...codi, transactionId: 'IDC123' }, { transactionId: T1, paidAt: at }).kind, 'same');
});

test('a different CoDi transaction on a CoDi charge is a second payment', () => {
  assert.equal(applyPayment(codi, { transactionId: T2, paidAt: at }).kind, 'extra');
});

test('undo works for cash only', () => {
  assert.equal(undoCash(codi, 'MISTAKE'), null);
  assert.equal(undoCash(pending, 'MISTAKE'), null);
  assert.equal(undoCash(cash, 'MISTAKE')?.status, 'PENDING');
});

test('undoing cash when CoDi also arrived leaves it paid by CoDi', () => {
  const r = undoCash({ ...cash, extraAmount: 130, extraPaidAt: at, extraTx: T2 }, 'NOT_PAID');
  assert.equal(r?.status, 'PAID');
  assert.equal(r?.via, 'CODI');
  assert.equal(r?.status === 'PAID' && r.transactionId, T2);
  assert.equal(r?.extraAmount, null);
});

test('every undo adds a line to the history and keeps the earlier ones', () => {
  const first = undoCash({ ...cash, paidAt: at }, 'MISTAKE', at)!;
  const second = undoCash({ ...cash, cashLog: first.cashLog }, 'NOT_PAID', at)!;
  assert.deepEqual(cashHistory(second.cashLog).map((e) => e.reason), ['MISTAKE', 'NOT_PAID']);
  assert.deepEqual(cashHistory(second.cashLog)[0], { amount: 130, cashAt: at, undoneAt: at, reason: 'MISTAKE' });
  assert.deepEqual(cashHistory(['basura', null]), []);
});

test('listAll follows every page, including empty ones', async () => {
  const pages = [{ data: [1], nextToken: 'a' }, { data: [] as number[], nextToken: 'b' }, { data: [2], nextToken: null }];
  let i = 0;
  assert.deepEqual(await listAll<number>(async () => pages[i++]), [1, 2]);
});

test('listAll fails instead of returning half a list', async () => {
  await assert.rejects(listAll(async () => ({ data: [], errors: [{ message: 'no' }] })), /no/);
});
