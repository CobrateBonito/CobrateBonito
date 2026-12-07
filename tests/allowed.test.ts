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

import { clabeCheckDigit, isValidClabe } from '../src/clabe.ts';

// Built here with the published rule, so the test does not copy the code under test.
const withDigit = (first17: string) => {
  const w = [3, 7, 1];
  let sum = 0;
  for (let i = 0; i < 17; i++) sum += (Number(first17[i]) * w[i % 3]) % 10;
  return first17 + String((10 - (sum % 10)) % 10);
};

test('a CLABE needs 18 digits and a correct check digit', () => {
  const ok = withDigit('01218000118359717');
  assert.equal(ok.length, 18);
  assert.equal(isValidClabe(ok), true);
  assert.equal(clabeCheckDigit(ok.slice(0, 17)), Number(ok[17]));
  const bad = ok.slice(0, 17) + String((Number(ok[17]) + 1) % 10);
  assert.equal(isValidClabe(bad), false);
  assert.equal(isValidClabe('123'), false);
  assert.equal(isValidClabe(undefined), false);
});

test('with "*" any valid CLABE is authorized, and a wrong one is not', () => {
  const ok = withDigit('00211802140135680');
  assert.equal(isAllowed(ok, '*'), true);
  assert.equal(isAllowed(ok, ' * '), true);
  assert.equal(isAllowed(ok.slice(0, 17) + String((Number(ok[17]) + 3) % 10), '*'), false);
  assert.equal(isAllowed(ok, A), false); // a list still means only that list
});
