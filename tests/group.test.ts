import test from 'node:test';
import assert from 'node:assert/strict';
import { duePlans, parsePlans, serializePlans, type Plan } from '../src/plans.ts';
import { firstMonth, groupPlan, keepsPhone, missingCharges, type GroupPerson } from '../src/group.ts';

const monthly: Plan = { id: 'mes', kind: 'MONTHLY', concept: 'Mensualidad', amount: 130, accountId: 'a1', start: '2026-08', months: 10, dueDay: 5 };
const once: Plan = { id: 'alta', kind: 'ONCE', concept: 'Inscripción', amount: 40, accountId: 'a1' };
const ana: GroupPerson = { id: 'p1', name: 'Ana', tel: '5500000001', status: 'ENROLLED', joinedAt: '2027-02-10T18:00:00Z' };

test('joining in February starts in March, unless the person asks to pay February', () => {
  assert.equal(firstMonth(monthly, '2027-02-10'), '2027-03');
  assert.equal(firstMonth(monthly, '2027-02-10', true), '2027-02');
});

test('before the cycle everyone starts with it; in its last month only that month is left; after it, none', () => {
  assert.equal(firstMonth(monthly, '2026-05-01'), '2026-08');
  assert.equal(firstMonth(monthly, '2027-05-20'), '2027-05');
  assert.equal(firstMonth(monthly, '2027-06-01'), '');
});

test('the enrolment is charged on joining and the fee from the first month, once each', () => {
  const now = missingCharges([once, monthly], [ana], [], '2027-02-10');
  assert.deepEqual(now.map((c) => c.concept), ['Inscripción']);
  const later = missingCharges([once, monthly], [ana], now, '2027-04-01');
  assert.deepEqual(later.map((c) => [c.month, c.amount, c.dueOn]), [['2027-03', 130, '2027-03-05'], ['2027-04', 130, '2027-04-05']]);
  assert.deepEqual(missingCharges([once, monthly], [ana], [...now, ...later], '2027-04-28'), []);
});

test('the charge id is the same for any writer, and a charge already there by person and month is not repeated', () => {
  const [a] = missingCharges([monthly], [{ ...ana, startMonth: '2027-02' }], [], '2027-02-10');
  const [b] = missingCharges([monthly], [{ ...ana, startMonth: '2027-02' }], [], '2027-02-27');
  assert.equal(a.id, b.id);
  assert.deepEqual(missingCharges([monthly], [{ ...ana, startMonth: '2027-02' }], [{ personId: 'p1', concept: 'Mensualidad', month: '2027-02' }], '2027-02-10'), []);
});

test('nothing is charged past the last month, nor to people who left, wait, or organize', () => {
  const rows = missingCharges([monthly], [{ ...ana, startMonth: '2027-05' }], [], '2027-09-01');
  assert.deepEqual(rows.map((c) => c.month), ['2027-05']);
  for (const p of [{ ...ana, status: 'RELEASED' }, { ...ana, status: 'WAITLIST' }, { ...ana, self: true }]) {
    assert.deepEqual(missingCharges([monthly], [p], [], '2027-04-01'), []);
  }
});

test('the day to pay survives saving, and a group offers no charge by hand', () => {
  assert.equal(groupPlan(parsePlans(serializePlans([once, monthly])))?.dueDay, 5);
  assert.deepEqual(duePlans([once, monthly], 'p1', [], '2027-03'), []);
  // A plan without a day to pay keeps working as before: offered when the collector taps the person.
  assert.equal(duePlans([{ ...monthly, dueDay: undefined }], 'p1', [], '2027-03').length, 1);
});

test('al dar de baja se conserva el número solo si queda deuda en un grupo', () => {
  const plans: Plan[] = [{ id: 'm', kind: 'MONTHLY', concept: 'Mensualidad', amount: 130, accountId: 'a', start: '2026-08', months: 10, dueDay: 5 }];
  assert.equal(keepsPhone(plans, [{ personId: 'p', status: 'PENDING' }], 'p'), true);
  assert.equal(keepsPhone(plans, [{ personId: 'p', status: 'PAID' }, { personId: 'otra', status: 'PENDING' }], 'p'), false);
  assert.equal(keepsPhone([], [{ personId: 'p', status: 'PENDING' }], 'p'), false);
});
