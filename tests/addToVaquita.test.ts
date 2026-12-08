import test from 'node:test';
import assert from 'node:assert/strict';
import { planAddPerson, sentWarning, whyNotAdd, type VaquitaCharge } from '../src/addToVaquita.ts';
import { buildOpenVaquita, buildVaquita, type Vaquita } from '../src/vaquita.ts';

const NOW = Date.parse('2026-12-06T18:00:00Z');
const built = (input: Parameters<typeof buildVaquita>[0], today = '2026-12-06'): Vaquita => {
  const b = buildVaquita(input, today);
  assert.ok(b.ok);
  return b.vaquita;
};
const charge = (id: string, personId: string, amount: number, extra: Partial<VaquitaCharge> = {}): VaquitaCharge => ({ id, personId, amount, period: 1, status: 'PENDING', ...extra });

test('adding a person to a total split recalculates everyone', () => {
  const v = built({ name: 'Cena', heads: 4, mode: 'ONCE', total: 1000 });
  const plan = planAddPerson(v, [charge('c1', 'a', 250), charge('c2', 'b', 250), charge('c3', 'c', 250), charge('c4', 'd', 250)], NOW);
  assert.ok(plan.ok);
  assert.equal(plan.vaquita?.heads, 5);
  assert.equal(plan.vaquita?.each, 200);
  assert.deepEqual(plan.changes.map((c) => c.amount), [200, 200, 200, 200]);
  assert.deepEqual(plan.rows.map((r) => r.amount), [200]);
});

test('a tanda is recalculated payment by payment, and the new person gets every payment', () => {
  const v = built({ name: 'Tanda', heads: 2, mode: 'TANDA', total: 1000, cadence: 'MONTHLY', periods: 2, start: '2027-01-05' });
  assert.equal(v.each, 250);
  const plan = planAddPerson(v, [
    charge('a1', 'a', 250, { period: 1 }), charge('a2', 'a', 250, { period: 2 }),
    charge('b1', 'b', 250, { period: 1 }), charge('b2', 'b', 250, { period: 2 }),
  ], NOW);
  assert.ok(plan.ok);
  assert.equal(plan.vaquita?.each, 166.67);
  // The new person takes the last place, so their rows carry the leftover cents: $333.34, not $333.33.
  assert.deepEqual(plan.rows.map((r) => r.amount), [166.67, 166.67]);
  assert.deepEqual(plan.changes.map((c) => c.amount), [166.67, 166.66, 166.67, 166.66]);
});

test('adding a person to a tanda that already started still recalculates it', () => {
  // Built when the start was still ahead; the person joins after it passed.
  const v = built({ name: 'Tanda', heads: 2, mode: 'TANDA', total: 1000, cadence: 'MONTHLY', periods: 2, start: '2026-12-01' }, '2026-11-30');
  const plan = planAddPerson(v, [
    charge('a1', 'a', 250, { period: 1 }), charge('a2', 'a', 250, { period: 2 }),
    charge('b1', 'b', 250, { period: 1 }), charge('b2', 'b', 250, { period: 2 }),
  ], NOW);
  assert.ok(plan.ok);
  assert.equal(plan.vaquita?.heads, 3);
});

test('it is refused once someone has paid, or while a payment code is still valid', () => {
  const v = built({ name: 'Cena', heads: 2, mode: 'ONCE', total: 1000 });
  const paid = planAddPerson(v, [charge('c1', 'a', 500, { status: 'PAID' }), charge('c2', 'b', 500)], NOW);
  assert.equal(paid.ok, false);
  assert.equal(!paid.ok && paid.reason, 'paid');
  const sent = planAddPerson(v, [charge('c1', 'a', 500, { sentAt: '2026-12-06T10:00:00Z', transactionId: 't' }), charge('c2', 'b', 500)], NOW);
  assert.equal(!sent.ok && sent.reason, 'sent');
  assert.equal(!sent.ok && sent.count, 1);
  // A code that already expired does not block it.
  const old = planAddPerson(v, [charge('c1', 'a', 500, { sentAt: '2026-12-04T10:00:00Z', transactionId: 't' }), charge('c2', 'b', 500)], NOW);
  assert.equal(old.ok, true);
  if (!paid.ok) assert.match(whyNotAdd(paid, () => ''), /Ya hay pagos/);
});

test('the organizer can accept the risk: the amounts change and the live codes are marked to be replaced', () => {
  const v = built({ name: 'Cena', heads: 2, mode: 'ONCE', total: 1000 });
  const rows = [charge('c1', 'a', 500, { sentAt: '2026-12-06T10:00:00Z', transactionId: 't' }), charge('c2', 'b', 500)];
  const plan = planAddPerson(v, rows, NOW, 2, { force: true });
  assert.ok(plan.ok);
  assert.deepEqual(plan.changes.map((c) => [c.id, c.amount]), [['c1', 333.33], ['c2', 333.33]]);
  assert.deepEqual(plan.resetCodes, ['c1']);
  // Having paid still stops it, accepted risk or not.
  const paid = planAddPerson(v, [charge('c1', 'a', 500, { status: 'PAID' })], NOW, 2, { force: true });
  assert.equal(!paid.ok && paid.reason, 'paid');
  assert.match(sentWarning(1), /pago doble/);
});

test('with a fixed amount per person nothing changes for the others, even after payments', () => {
  const v = built({ name: 'Cena', heads: 3, mode: 'ONCE', each: 180 });
  const plan = planAddPerson(v, [charge('c1', 'a', 180, { status: 'PAID' }), charge('c2', 'b', 180), charge('c3', 'c', 180)], NOW);
  assert.ok(plan.ok);
  assert.equal(plan.vaquita?.heads, 4);
  assert.equal(plan.vaquita?.each, 180);
  assert.deepEqual(plan.changes, []);
  assert.deepEqual(plan.rows.map((r) => r.amount), [180]);
});

test('while the signup is open the person is just counted later; a vaquita closed with nobody cannot take a single first person', () => {
  const open = buildOpenVaquita({ name: 'Cena', total: 1000, until: '2026-12-07T18:00:00Z', mode: 'ONCE' });
  assert.ok(open.ok);
  const plan = planAddPerson(open.vaquita, [], NOW);
  assert.ok(plan.ok);
  assert.deepEqual(plan.rows, []);
  assert.equal(plan.vaquita?.heads, 0);
  const empty: Vaquita = { ...open.vaquita, closedAt: '2026-12-06T17:00:00Z' };
  // The 2–100 floor is asked only when creating (the form); a closed-empty vaquita still takes its first person.
  const first = planAddPerson(empty, [], NOW);
  assert.ok(first.ok);
  assert.equal(first.vaquita?.heads, 1);
});

test('a vaquita with free places: the new person takes one and nothing changes', () => {
  const v = built({ name: 'Cena', heads: 6, mode: 'ONCE', total: 1080 });
  const plan = planAddPerson(v, [charge('c1', 'a', 180), charge('c2', 'b', 180)], NOW, 2);
  assert.ok(plan.ok);
  assert.equal(plan.vaquita?.heads, 6);
  assert.deepEqual(plan.changes, []);
  assert.deepEqual(plan.rows.map((r) => r.amount), [180]);
  // Even after a payment: the amounts do not move, so it is allowed.
  const paid = planAddPerson(v, [charge('c1', 'a', 180, { status: 'PAID' })], NOW, 1);
  assert.equal(paid.ok, true);
  // When the places are full, one more changes everything.
  const full = planAddPerson(v, [charge('c1', 'a', 180)], NOW, 6);
  assert.ok(full.ok);
  assert.equal(full.vaquita?.heads, 7);
});

test('not a vaquita: nothing to recalculate', () => {
  assert.deepEqual(planAddPerson(null, [], NOW), { ok: true, vaquita: null, changes: [], rows: [], resetCodes: [] });
});
