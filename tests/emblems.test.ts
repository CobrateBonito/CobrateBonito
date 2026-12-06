import test from 'node:test';
import assert from 'node:assert/strict';
import { EMBLEMS, emblemOf, freeEmblems, isEmblemId, pickEmblems } from '../src/emblems.ts';

test('the bank has more different pictures than a vaquita can hold, each with its own id and name', () => {
  assert.ok(EMBLEMS.length >= 100);
  assert.equal(new Set(EMBLEMS.map((e) => e.id)).size, EMBLEMS.length);
  assert.equal(new Set(EMBLEMS.map((e) => e.name)).size, EMBLEMS.length);
  assert.ok(EMBLEMS.every((e) => e.art?.startsWith('/sellos/') && e.bg && e.glyph));
});

test('the first drawings of the app are still recognized but never offered', () => {
  assert.equal(isEmblemId('gato'), true);
  assert.equal(emblemOf('gato')?.name, 'Gato');
  assert.equal(isEmblemId('cobrador-rosa'), true);
  assert.equal(isEmblemId(''), false);
  assert.equal(isEmblemId('nada'), false);
  assert.ok(!freeEmblems([]).some((e) => e.id === 'gato'));
});

test('pictures already taken are never offered again, and small groups only see round badges', () => {
  const first = pickEmblems([], 3);
  assert.equal(first.length, 3);
  assert.ok(first.every((e) => !e.square));
  const taken = EMBLEMS.filter((e) => !e.square).map((e) => e.id);
  const next = pickEmblems(taken, 3);
  assert.ok(next.every((e) => e.square && !taken.includes(e.id)));
  assert.deepEqual(pickEmblems(EMBLEMS.map((e) => e.id), 3), []);
});
