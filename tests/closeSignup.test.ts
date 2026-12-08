import test from 'node:test';
import assert from 'node:assert/strict';
import { closeSignup, type CloseCharge, type CloseStore } from '../src/closeSignup.ts';
import { buildOpenVaquita, finishSignup, parseVaquita, signupState, timeLeft, todayMx, whenLabel } from '../src/vaquita.ts';

const T0 = Date.parse('2026-12-06T18:00:00Z');
const open = (until: string, extra: Partial<Parameters<typeof buildOpenVaquita>[0]> = {}) => {
  const b = buildOpenVaquita({ name: 'Cena', total: 1000, until, mode: 'ONCE', ...extra });
  assert.ok(b.ok);
  return b.vaquita;
};

function fakeStore(names: string[], already: string[] = []) {
  const charges: CloseCharge[] = [];
  let saved = '';
  const store: CloseStore = {
    members: async () => names.map((n, i) => ({ id: `p${i}`, name: n, tel: '5512345678' })),
    charged: async () => new Set(already),
    addCharge: async (r) => { charges.push(r); },
    save: async (_id, json) => { saved = json; },
  };
  return { store, charges, saved: () => saved };
}

test('an open vaquita has no people and no amount yet, and survives being stored', () => {
  const v = open('2026-12-07T18:00:00Z');
  assert.equal(v.heads, 0);
  assert.equal(v.each, 0);
  const back = parseVaquita(JSON.stringify(v));
  assert.deepEqual(back, v);
  assert.equal(signupState(v, T0), 'open');
  assert.equal(signupState(v, Date.parse('2026-12-07T18:00:01Z')), 'due');
  assert.equal(signupState({ ...v, closedAt: 'x' }, T0), 'closed');
  assert.equal(signupState(null, T0), 'none');
});

test('an open vaquita needs a name, a total and a time limit', () => {
  assert.equal(buildOpenVaquita({ name: 'x', total: 100, until: '2026-12-07T00:00:00Z', mode: 'ONCE' }).ok, false);
  assert.equal(buildOpenVaquita({ name: 'Cena', total: 0, until: '2026-12-07T00:00:00Z', mode: 'ONCE' }).ok, false);
  assert.equal(buildOpenVaquita({ name: 'Cena', total: 100, until: 'nunca', mode: 'ONCE' }).ok, false);
  assert.equal(buildOpenVaquita({ name: 'Cena', total: 100, until: '2026-12-07T00:00:00Z', mode: 'TANDA' }).ok, false);
});

test('closing splits the total between whoever signed up', () => {
  const v = open('2026-12-06T17:00:00Z');
  const done = finishSignup(v, 4, T0)!;
  assert.equal(done.heads, 4);
  assert.equal(done.each, 250);
  assert.equal(done.signupUntil, v.signupUntil);
  assert.ok(done.closedAt);
  assert.equal(finishSignup(v, 0, T0)!.heads, 0);
});

test('closing a tanda whose first payment day already passed still splits it', () => {
  // Built when the start was still ahead; closed after it passed.
  const b = buildOpenVaquita({ name: 'Cena', total: 1000, until: '2026-12-06T17:00:00Z', mode: 'TANDA', cadence: 'WEEKLY', periods: 2, start: '2026-12-01' }, '2026-11-30');
  assert.ok(b.ok);
  if (!b.ok) return;
  const done = finishSignup(b.vaquita, 2, T0)!;
  assert.equal(done.heads, 2);
  assert.equal(done.each, 250);
});

test('closeSignup waits for the time limit, then charges each person once', async () => {
  const v = open('2026-12-06T17:00:00Z');
  const project = { id: 'j1', accountId: 'a1', vaquitaJson: JSON.stringify(open('2026-12-07T17:00:00Z')) };
  const early = fakeStore(['Ana', 'Beto']);
  assert.equal(await closeSignup(project, early.store, T0), 'not-due');
  assert.equal(early.charges.length, 0);

  const late = fakeStore(['Ana', 'Beto', 'Caro']);
  assert.equal(await closeSignup({ ...project, vaquitaJson: JSON.stringify(v) }, late.store, T0), 'closed');
  assert.equal(late.charges.length, 3);
  // The last one signed up carries the leftover cent, so the three charges add up to $1,000 exactly.
  assert.deepEqual(late.charges.map((c) => c.amount), [333.33, 333.33, 333.34]);
  assert.equal(late.charges[0].dueOn, '2026-12-06');
  const saved = parseVaquita(late.saved())!;
  assert.equal(saved.heads, 3);
  assert.equal(signupState(saved, T0), 'closed');
  // Once closed, running it again does nothing.
  assert.equal(await closeSignup({ ...project, vaquitaJson: late.saved() }, late.store, T0), 'not-open');
});

test('a retry after a half-finished close does not charge anyone twice', async () => {
  const v = open('2026-12-06T17:00:00Z', { mode: 'TANDA', cadence: 'MONTHLY', periods: 2, start: '2027-01-05' });
  const s = fakeStore(['Ana', 'Beto'], ['p0']);
  assert.equal(await closeSignup({ id: 'j1', accountId: 'a1', vaquitaJson: JSON.stringify(v) }, s.store, T0), 'closed');
  assert.deepEqual(s.charges.map((c) => [c.personId, c.period, c.amount]), [['p1', 1, 250], ['p1', 2, 250]]);
});

test('the organizer can close early, and an empty list just closes', async () => {
  const v = open('2026-12-09T17:00:00Z');
  const s = fakeStore(['Ana', 'Beto']);
  assert.equal(await closeSignup({ id: 'j1', accountId: 'a1', vaquitaJson: JSON.stringify(v) }, s.store, T0, { force: true }), 'closed');
  assert.equal(s.charges[0].amount, 500);
  const none = fakeStore([]);
  assert.equal(await closeSignup({ id: 'j2', accountId: 'a1', vaquitaJson: JSON.stringify(v) }, none.store, T0, { force: true }), 'empty');
  const emptyBack = parseVaquita(none.saved())!;
  assert.equal(emptyBack.heads, 0);
  assert.equal(signupState(emptyBack, T0), 'closed');
});

test('closing without an account to charge into fails instead of losing the list', async () => {
  // Two members, so the close gets past the split (one member alone is below the 2–100 floor) and fails on the account.
  const s = fakeStore(['Ana', 'Beto']);
  const v = open('2026-12-06T17:00:00Z');
  assert.equal(await closeSignup({ id: 'j1', accountId: null, vaquitaJson: JSON.stringify(v) }, s.store, T0), 'failed');
  assert.equal(s.saved(), '');
});

test('labels use Mexico City time', () => {
  assert.equal(todayMx(Date.parse('2026-12-07T03:00:00Z')), '2026-12-06');
  assert.equal(whenLabel('2026-12-07T00:30:00Z'), '6 de diciembre, 18:30');
  assert.equal(timeLeft('2026-12-06T18:35:00Z', T0), '35 min');
  assert.equal(timeLeft('2026-12-06T20:10:00Z', T0), '2 h 10 min');
  assert.equal(timeLeft('2026-12-09T18:00:00Z', T0), '3 días');
  assert.equal(timeLeft('2026-12-06T17:00:00Z', T0), 'ya terminó');
});
