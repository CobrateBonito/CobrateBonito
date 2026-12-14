import test from 'node:test';
import assert from 'node:assert/strict';
import { accountsToActivate, businessDaysBetween, checkDue, checkGap, waitStage } from '../src/accountCheck.ts';

const MIN = 60_000;
const HOUR = 60 * MIN;
const T0 = Date.parse('2026-12-07T16:00:00Z'); // a Monday, 10:00 in Mexico City

test('every minute at first, then every 5 minutes, then every hour for a day, then every day', () => {
  assert.equal(checkGap(T0, T0 + 30_000), MIN);
  assert.equal(checkGap(T0, T0 + 2.9 * MIN), MIN);
  assert.equal(checkGap(T0, T0 + 3 * MIN), 5 * MIN);
  assert.equal(checkGap(T0, T0 + 17 * MIN), 5 * MIN);
  assert.equal(checkGap(T0, T0 + 18 * MIN), HOUR);
  assert.equal(checkGap(T0, T0 + 20 * HOUR), HOUR);
  assert.equal(checkGap(T0, T0 + 26 * HOUR), 24 * HOUR);
});

test('business days skip weekends', () => {
  // Registered on a Monday: the 5th business day after it is the next Monday.
  assert.equal(businessDaysBetween(T0, Date.parse('2026-12-11T16:00:00Z')), 4); // Friday
  assert.equal(businessDaysBetween(T0, Date.parse('2026-12-14T16:00:00Z')), 5); // next Monday
  // Registered on a Friday: the weekend does not count.
  const fri = Date.parse('2026-12-11T16:00:00Z');
  assert.equal(businessDaysBetween(fri, Date.parse('2026-12-14T16:00:00Z')), 1);
});

test('it keeps checking once a day after the usual 5 business days, up to 30 days', () => {
  assert.equal(checkGap(T0, T0 + 9 * 24 * HOUR), 24 * HOUR);
  assert.equal(checkGap(T0, T0 + 30 * 24 * HOUR), 24 * HOUR);
  assert.equal(checkGap(T0, T0 + 30 * 24 * HOUR + MIN), null);
  const at = new Date(T0).toISOString();
  assert.equal(waitStage(at, Date.parse('2026-12-14T16:00:00Z')), 'normal'); // 5th business day
  assert.equal(waitStage(at, Date.parse('2026-12-15T16:00:00Z')), 'late');
  assert.equal(waitStage(at, T0 + 31 * 24 * HOUR), 'stopped');
  assert.equal(waitStage(null, T0), 'normal');
});

test('an activation notice only touches the record with the same Pey id and CLABE', () => {
  const accounts = [
    { id: 'a', peyId: 'P1', clabe: '111', codiStatus: 'PROCESSING' },
    { id: 'b', peyId: 'P1', clabe: '222', codiStatus: 'PENDING' },
    { id: 'c', peyId: 'P2', clabe: '111', codiStatus: 'PENDING' },
    { id: 'd', peyId: 'P1', clabe: '111', codiStatus: 'ACTIVE' },
  ];
  assert.deepEqual(accountsToActivate(accounts, 'P1', '111').map((a) => a.id), ['a']);
  assert.deepEqual(accountsToActivate(accounts, undefined, '111'), []);
  assert.deepEqual(accountsToActivate(accounts, 'P1', undefined), []);
});

test('a check is due when enough time passed since the last one, with a little slack', () => {
  assert.equal(checkDue(T0, null, T0 + 10_000), true);
  assert.equal(checkDue(T0, T0 + 60_000, T0 + 100_000), false);
  assert.equal(checkDue(T0, T0 + 60_000, T0 + 118_000), true); // 58 s later: the scheduler drifted a bit
  assert.equal(checkDue(T0, T0 + 4 * MIN, T0 + 8 * MIN), false); // 5-minute phase
  assert.equal(checkDue(T0, T0 + 4 * MIN, T0 + 9 * MIN), true);
  assert.equal(checkDue(T0, T0 + 19 * MIN, T0 + 70 * MIN), false); // hourly phase
  assert.equal(checkDue(T0, T0 + 19 * MIN, T0 + 79 * MIN), true);
  assert.equal(checkDue(T0, T0 + 29 * 24 * HOUR, T0 + 31 * 24 * HOUR), false); // over
});
