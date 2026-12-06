import test from 'node:test';
import assert from 'node:assert/strict';
import { businessDaysBetween, checkDue, checkGap } from '../src/accountCheck.ts';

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

test('it stops after the 5 business days, skipping weekends', () => {
  // Registered on a Monday: the 5th business day after it is the next Monday.
  assert.equal(businessDaysBetween(T0, Date.parse('2026-12-11T16:00:00Z')), 4); // Friday
  assert.equal(businessDaysBetween(T0, Date.parse('2026-12-14T16:00:00Z')), 5); // next Monday
  assert.equal(checkGap(T0, Date.parse('2026-12-14T16:00:00Z')), 24 * HOUR);
  assert.equal(checkGap(T0, Date.parse('2026-12-15T16:00:00Z')), null);
  // Registered on a Friday: the weekend does not count.
  const fri = Date.parse('2026-12-11T16:00:00Z');
  assert.equal(businessDaysBetween(fri, Date.parse('2026-12-14T16:00:00Z')), 1);
  assert.equal(checkGap(fri, Date.parse('2026-12-18T16:00:00Z')), 24 * HOUR);
  assert.equal(checkGap(fri, Date.parse('2026-12-19T16:00:00Z')), 24 * HOUR);
  assert.equal(checkGap(fri, Date.parse('2026-12-21T16:00:00Z')), null);
});

test('a check is due when enough time passed since the last one, with a little slack', () => {
  assert.equal(checkDue(T0, null, T0 + 10_000), true);
  assert.equal(checkDue(T0, T0 + 60_000, T0 + 100_000), false);
  assert.equal(checkDue(T0, T0 + 60_000, T0 + 118_000), true); // 58 s later: the scheduler drifted a bit
  assert.equal(checkDue(T0, T0 + 4 * MIN, T0 + 8 * MIN), false); // 5-minute phase
  assert.equal(checkDue(T0, T0 + 4 * MIN, T0 + 9 * MIN), true);
  assert.equal(checkDue(T0, T0 + 19 * MIN, T0 + 70 * MIN), false); // hourly phase
  assert.equal(checkDue(T0, T0 + 19 * MIN, T0 + 79 * MIN), true);
  assert.equal(checkDue(T0, T0 + 6 * 24 * HOUR, Date.parse('2026-12-20T16:00:00Z')), false); // over
});
