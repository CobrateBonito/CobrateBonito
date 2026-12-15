import test from 'node:test';
import assert from 'node:assert/strict';
import { duePlans, parsePlans, serializePlans, type Plan } from '../src/plans.ts';
import { advanceCharge, firstMonth, firstPayment, groupPlan, groupReminder, keepsPhone, missingCharges, owing, tapCharge, codiNumber, voluntaryPlan, type GroupPerson } from '../src/group.ts';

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

test('quién falta suma todos los meses, incluye bajas y omite lo pagado y lo futuro', () => {
  const people = [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Beto (baja)' }, { id: 'c', name: 'Caro' }, { id: 'yo', name: 'Yo', self: true }];
  const charge = (personId: string, month: string, status = 'PENDING') => ({ personId, month, status, amount: 130 });
  const rows = owing(people, [charge('a', '2026-11'), charge('a', '2026-12'), charge('b', '2026-10'), charge('c', '2026-11', 'PAID'), charge('c', '2027-01'), charge('yo', '2026-12')], '2026-12-13');
  assert.deepEqual(rows.map((r) => [r.person.id, r.total]), [['b', 130], ['a', 260]]);
});

test('el recordatorio dice qué debe, con y sin enlace', () => {
  assert.equal(groupReminder('Ana López', 'Danza', '$260', ['Mensualidad de noviembre', 'Mensualidad de diciembre'], 'https://x/p'), 'Hola, Ana. Te falta pagar $260 de Danza: Mensualidad de noviembre, Mensualidad de diciembre. https://x/p');
  assert.equal(groupReminder('Beto', 'Danza', '$40', ['Inscripción'], ''), 'Hola, Beto. Te falta pagar $40 de Danza: Inscripción.');
});

test('el llavero abre el cobro solo cuando hay exactamente uno pendiente', () => {
  const plans: Plan[] = [{ id: 'm', kind: 'MONTHLY', concept: 'Mensualidad', amount: 130, accountId: 'a', start: '2026-11', months: 3, dueDay: 5 }];
  const person: GroupPerson = { id: 'p', name: 'Ana', tel: '5500000001', status: 'ENROLLED', startMonth: '2026-11' };
  const charge = (id: string, month: string, status = 'PENDING') => ({ id, personId: 'p', concept: 'Mensualidad', month, status });
  assert.equal(tapCharge(plans, person, [charge('1', '2026-11', 'PAID'), charge('2', '2026-12')], '2026-12-13'), '2');
  assert.equal(tapCharge(plans, person, [charge('1', '2026-11'), charge('2', '2026-12')], '2026-12-13'), '');
  assert.equal(tapCharge(plans, person, [charge('1', '2026-11')], '2026-12-13'), '', 'diciembre aún no está escrito');
  assert.equal(tapCharge([], person, [charge('2', '2026-12')], '2026-12-13'), '');
});

test('la solicitud va al número con CoDi cuando registraron otro', () => {
  assert.equal(codiNumber({ tel: '1', helpers: ['2', '3'], sendTo: '3' }), '3');
  assert.equal(codiNumber({ tel: '1', helpers: ['2'], sendTo: '1' }), '2');
  assert.equal(codiNumber({ tel: '1', helpers: [] }), '1');
});

// --- Voluntary cooperation, and paying the first charge right after joining ---

const voluntary: Plan = { ...monthly, voluntary: true };

test('a plan keeps its voluntary mark when saved and read back, and only a monthly plan can have it', () => {
  const back = parsePlans(serializePlans([voluntary, { ...once, voluntary: true } as Plan]));
  assert.equal(back[0].voluntary, true);
  assert.equal(back[1].voluntary, undefined);
  assert.equal(parsePlans(serializePlans([monthly]))[0].voluntary, undefined);
});

test('only the charge of the voluntary plan is a suggestion', () => {
  assert.equal(voluntaryPlan([once, voluntary], 'Mensualidad')?.amount, 130);
  assert.equal(voluntaryPlan([once, voluntary], 'Inscripción'), null);
  assert.equal(voluntaryPlan([once, monthly], 'Mensualidad'), null);
});

test('with no enrolment, someone who starts next month can pay that first month now, and it confirms the place', () => {
  const early = advanceCharge([monthly], ana, '2027-02-10');
  assert.equal(early?.month, '2027-03');
  assert.equal(early?.dueOn, '2027-03-05');
  assert.equal(early?.confirmsPlace, true);
  // Same id the scheduled job writes in March: the month is never charged twice.
  const [march] = missingCharges([monthly], [ana], [], '2027-03-01');
  assert.equal(early?.id, march.id);
  assert.deepEqual(missingCharges([monthly], [ana], [early!], '2027-03-01'), []);
});

test('before the cycle starts, the first month can also be paid now', () => {
  assert.equal(advanceCharge([monthly], { ...ana, joinedAt: '2026-05-01T10:00:00Z' }, '2026-05-01')?.month, '2026-08');
});

test('nothing is written in advance when something is already owed today, or the person does not pay', () => {
  assert.equal(advanceCharge([once, monthly], ana, '2027-02-10'), null);
  assert.equal(advanceCharge([monthly], { ...ana, startMonth: '2027-02' }, '2027-02-10'), null);
  for (const p of [{ ...ana, status: 'RELEASED' }, { ...ana, status: 'WAITLIST' }, { ...ana, self: true }]) {
    assert.equal(advanceCharge([monthly], p, '2027-02-10'), null);
  }
  assert.equal(advanceCharge([monthly], ana, '2027-06-01'), null);
});

test('the first payment is the earliest charge, named for the signup page', () => {
  const rows = missingCharges([once, monthly], [ana], [], '2027-02-10');
  assert.deepEqual(firstPayment([once, monthly], rows), { what: 'Inscripción', amount: 40, voluntary: false });
  const early = advanceCharge([voluntary], ana, '2027-02-10')!;
  assert.deepEqual(firstPayment([voluntary], [early]), { what: 'Mensualidad de marzo', amount: 130, voluntary: true });
  assert.equal(firstPayment([monthly], []), null);
});

test('the reminder of a voluntary group says the amount is a suggestion', () => {
  const text = groupReminder('Ana López', 'Danza', '$130', ['Mensualidad de marzo'], 'https://x/p', true);
  assert.match(text, /aportación/);
  assert.match(text, /sugerido es \$130/);
  assert.doesNotMatch(text, /Te falta pagar/);
});
