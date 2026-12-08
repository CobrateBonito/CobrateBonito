// Step-up unit tests: the pure logic in src/stepUp.ts, with fake Cognito calls. The dialog itself
// (stepUp.tsx) is not rendered here — node --test has no DOM — so what needs a deployed backend or
// a browser stays a documented pending item, not a fake test (see the note at the end).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STEP_UP_VALID_MS,
  clearStepUpVerification,
  markStepUpVerified,
  runIfStepUpFresh,
  sendStepUpCode,
  stepUpFresh,
  verifyStepUpCode,
  type StepUpAuth,
} from '../src/stepUp.ts';

/** Cognito accepts the code 123456. */
const okAuth: StepUpAuth = {
  sendCode: async () => undefined,
  verifyCode: async (code) => { assert.equal(code, '123456'); },
};

/** Cognito rejects the code: wrong or expired. */
const wrongAuth: StepUpAuth = {
  sendCode: async () => undefined,
  verifyCode: async () => {
    throw Object.assign(new Error('Invalid verification code provided, please try again.'), { name: 'CodeMismatchException' });
  },
};

/** Cognito cannot be reached at all. */
const downAuth: StepUpAuth = {
  sendCode: async () => { throw new Error('Network Error'); },
  verifyCode: async () => { throw new Error('Network Error'); },
};

test('without a step-up the action does not run', () => {
  clearStepUpVerification();
  assert.equal(stepUpFresh(), false);
  let ran = false;
  assert.equal(runIfStepUpFresh(() => { ran = true; }), false);
  assert.equal(ran, false);
});

test('after a verified code the action runs', async () => {
  clearStepUpVerification();
  assert.deepEqual(await verifyStepUpCode(okAuth, '123456'), { ok: true });
  assert.equal(stepUpFresh(), true);
  let ran = false;
  assert.equal(runIfStepUpFresh(() => { ran = true; }), true);
  assert.equal(ran, true);
});

test('a code with spaces still verifies', async () => {
  clearStepUpVerification();
  assert.deepEqual(await verifyStepUpCode(okAuth, '123 456'), { ok: true });
});

test('a short code is rejected without calling Cognito', async () => {
  clearStepUpVerification();
  let calls = 0;
  const counting: StepUpAuth = {
    sendCode: async () => undefined,
    verifyCode: async () => { calls++; },
  };
  assert.deepEqual(await verifyStepUpCode(counting, '123'), { ok: false, reason: 'invalid-code' });
  assert.equal(calls, 0);
  assert.equal(stepUpFresh(), false);
  let ran = false;
  assert.equal(runIfStepUpFresh(() => { ran = true; }), false);
  assert.equal(ran, false);
});

test('a wrong code is rejected and nothing is verified', async () => {
  clearStepUpVerification();
  assert.deepEqual(await verifyStepUpCode(wrongAuth, '999999'), { ok: false, reason: 'invalid-code' });
  assert.equal(stepUpFresh(), false);
});

test('when Cognito cannot be reached the code is not blamed', async () => {
  clearStepUpVerification();
  assert.deepEqual(await verifyStepUpCode(downAuth, '123456'), { ok: false, reason: 'failed' });
  assert.deepEqual(await sendStepUpCode(downAuth), { ok: false, reason: 'send-failed' });
  assert.equal(stepUpFresh(), false);
});

test('sending the code works when Cognito answers', async () => {
  assert.deepEqual(await sendStepUpCode(okAuth), { ok: true });
});

test('a passed step-up only lasts a while', () => {
  clearStepUpVerification();
  assert.equal(STEP_UP_VALID_MS, 10 * 60 * 1000);
  const t0 = Date.now();
  markStepUpVerified(t0);
  assert.equal(stepUpFresh(t0 + STEP_UP_VALID_MS - 1000), true);
  assert.equal(stepUpFresh(t0 + STEP_UP_VALID_MS), false);
  clearStepUpVerification();
  assert.equal(stepUpFresh(), false);
});

// Pending, not faked here: the dialog itself (StepUpDialog in stepUp.tsx) needs a browser —
// that the code is sent when it opens, that a wrong code shows the error and the action does not
// run, and that cancelling runs nothing — plus the end-to-end check against the deployed backend
// (a real code from a real Cognito user pool opens each sensitive action). Those belong to the
// QA pass with the deployed app, not to this file.
