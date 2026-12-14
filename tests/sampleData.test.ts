import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleData } from '../src/sampleData.ts';
import { parseVaquita, signupState } from '../src/vaquita.ts';
import { groupPlan, missingCharges, owing } from '../src/group.ts';
import { parsePlans } from '../src/plans.ts';

const today = '2026-12-13';
const now = '2026-12-13T18:00:00.000Z';
const data = sampleData(today, now, 'cuenta', 'abc');

test('los datos de ejemplo traen un proyecto de cada tipo, con pagos hechos y pendientes', () => {
  const kinds = data.projects.map((p) => {
    if (groupPlan(parsePlans(p.plansJson))) return 'grupo';
    const v = parseVaquita(p.vaquitaJson, today);
    assert.ok(v, p.name);
    return signupState(v, Date.parse(now)) === 'open' ? (v.total ? 'link-total' : 'link-cuota') : v.mode;
  });
  assert.deepEqual(kinds.sort(), ['ONCE', 'TANDA', 'grupo', 'link-cuota', 'link-total']);
  assert.ok(data.charges.some((c) => c.status === 'PAID'));
  assert.ok(data.charges.some((c) => c.status === 'PENDING'));
});

test('los números son de ejemplo, los ids no se repiten y cada cobro tiene a su persona', () => {
  for (const t of data.people.flatMap((p) => [p.tel, ...(p.helpers ?? [])])) assert.match(t, /^550000\d{4}$/);
  const ids = [...data.projects, ...data.people, ...data.charges].map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const c of data.charges) assert.ok(data.people.some((p) => p.id === c.personId && p.projectId === c.projectId), c.id);
});

test('en el taller no queda nada por generar y hay quien debe, incluida una baja', () => {
  const taller = data.projects.find((p) => p.plansJson)!;
  const members = data.people.filter((p) => p.projectId === taller.id);
  const rows = data.charges.filter((c) => c.projectId === taller.id);
  assert.deepEqual(missingCharges(parsePlans(taller.plansJson), members, rows, today), []);
  const debt = owing(members, rows, today);
  assert.deepEqual(debt.map((r) => r.person.name).sort(), ['Bruno Salas', 'Celia Ríos', 'Dora Luna', 'Ernesto (baja)']);
});

test('también sirven en enero, al cruzar de año', () => {
  assert.ok(sampleData('2027-01-05', '2027-01-05T12:00:00.000Z', 'a', 's').charges.length > 0);
});
