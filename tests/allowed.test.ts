import test from 'node:test';
import assert from 'node:assert/strict';
import { allowedClabes, isAllowed, isPeyId } from '../amplify/functions/pey/allowed.ts';

const A = '000000000000000001';
const B = '000000000000000002';

test('the list accepts several CLABEs and ignores spaces and junk', () => {
  assert.deepEqual([...allowedClabes(` ${A}, ${B} ;123,abc`)], [A, B]);
});

test('only a CLABE on the list is authorized', () => {
  assert.equal(isAllowed(A, A), true);
  assert.equal(isAllowed(B, A), false);
  assert.equal(isAllowed(undefined, A), false);
});

test('an empty or missing list authorizes nothing', () => {
  assert.equal(isAllowed(A, ''), false);
  assert.equal(isAllowed(A, undefined), false);
  assert.equal(isAllowed('', 'sin-cuentas'), false);
});

test('a Pey id cannot change the request path', () => {
  assert.equal(isPeyId('01JABCDEF0123456789ABCDEFG'), true);
  assert.equal(isPeyId('../transaction/x'), false);
  assert.equal(isPeyId('a?b=1'), false);
  assert.equal(isPeyId(null), false);
});
