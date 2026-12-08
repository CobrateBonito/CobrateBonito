/**
 * Step-up: a fresh check that the person tapping is the account holder, right before a sensitive
 * action runs. Without a passed step-up the action does not run at all.
 *
 * What it verifies, really
 * -------------------------
 * A 6-digit code Cognito sends to the account email, checked server-side by Cognito:
 * `sendUserAttributeVerificationCode({ userAttributeKey: 'email' })` sends it and
 * `confirmUserAttribute({ userAttributeKey: 'email', confirmationCode })` verifies it. It is the
 * same mechanism the app already trusts for its most destructive action, "borrar todo"
 * (DangerZone / onWipe in App.tsx), so no new trust is invented here.
 *
 * Why not the TOTP code from the authenticator app
 * ------------------------------------------------
 * Amplify v6 (`aws-amplify/auth`, the version this repo uses) exposes no re-verification of TOTP
 * outside the sign-in flow: `verifyTOTPSetup` only works during setup, with the session from
 * `setUpTOTP`, and `fetchMFAPreference` only reads whether MFA is on. Asking for the 6 digits of
 * the authenticator app without a call that checks them would be theatre, so this file does not
 * ask for them. TOTP still protects the sign-in itself, where Cognito does check it.
 *
 * Why not re-enter the password
 * -----------------------------
 * `signIn` while a session is active throws `UserAlreadyAuthenticatedException` in Amplify v6
 * (the `assertUserNotAuthenticated` gate; upstream is only removing it for a future multi-session
 * mode). The only way to re-enter the password would be to sign out first, which would throw the
 * person out of the app (the Authenticator in main.tsx) in the middle of the action. So the
 * password is not asked here either.
 *
 * What this does NOT prove
 * ------------------------
 * It proves access to the account email inbox at the moment of the action, not possession of the
 * authenticator app. A future backend step could check TOTP for real (for example Cognito
 * `VerifySoftwareToken` with the access token, from a Lambda the app calls), and then the dialog
 * in stepUp.tsx could ask for the authenticator code instead. Until then, do not present this
 * step-up as "verified with the authenticator app".
 *
 * How long a passed step-up lasts
 * -------------------------------
 * Ten minutes (`STEP_UP_VALID_MS`): several sensitive taps in a row ask once, and a phone left
 * open on a table does not stay verified. The timestamp lives only in this module (in memory), so
 * it dies with the page; nothing is stored in localStorage.
 *
 * The pure logic lives here, with no React and no UI imports, so `node --test` can test it (see
 * tests/stepup.test.ts). The dialog and the hook live in stepUp.tsx, which passes the real
 * Amplify calls in through `StepUpAuth`.
 */
import { cleanCode } from './totp.ts';

/** A passed step-up stays valid this long. */
export const STEP_UP_VALID_MS = 10 * 60 * 1000;

/** The two Cognito calls behind a step-up. Injected so tests can pass a fake; the app passes the
 * real Amplify calls (see defaultStepUpAuth in stepUp.tsx). */
export type StepUpAuth = {
  sendCode: () => Promise<void>;
  verifyCode: (code: string) => Promise<void>;
};

/** When the last step-up passed, as a Date.now() timestamp. In memory only. */
let verifiedAt = 0;

/** Whether a step-up passed recently enough that the action can run without asking again. */
export function stepUpFresh(now = Date.now()): boolean {
  return now - verifiedAt < STEP_UP_VALID_MS;
}

/** Records a passed step-up. Called by verifyStepUpCode on success; exported for tests. */
export function markStepUpVerified(now = Date.now()): void {
  verifiedAt = now;
}

/** Forgets a passed step-up (tests; also the right call on sign-out, if the app ever needs it). */
export function clearStepUpVerification(): void {
  verifiedAt = 0;
}

/** Runs `action` only when a step-up passed recently; otherwise returns false and runs nothing. */
export function runIfStepUpFresh(action: () => void, now = Date.now()): boolean {
  if (!stepUpFresh(now)) return false;
  action();
  return true;
}

export type StepUpSend = { ok: true } | { ok: false; reason: 'send-failed' };

/** Sends the step-up code to the account email. 'send-failed' means Cognito could not be reached. */
export async function sendStepUpCode(auth: StepUpAuth): Promise<StepUpSend> {
  try {
    await auth.sendCode();
    return { ok: true };
  } catch {
    return { ok: false, reason: 'send-failed' };
  }
}

export type StepUpVerify = { ok: true } | { ok: false; reason: 'invalid-code' | 'failed' };

/**
 * Checks a 6-digit code against Cognito. The format is checked first, without calling Cognito:
 * a code that is not 6 digits is 'invalid-code' and no verification is attempted.
 * A rejection from Cognito is 'invalid-code' — the code itself is wrong or expired — except when
 * the failure is plainly the connection, which is 'failed' so the dialog does not blame the code
 * for a network problem. This matches how "borrar todo" already treats a rejected code.
 */
export async function verifyStepUpCode(auth: StepUpAuth, code: string, now = Date.now()): Promise<StepUpVerify> {
  const digits = cleanCode(code);
  if (digits.length !== 6) return { ok: false, reason: 'invalid-code' };
  try {
    await auth.verifyCode(digits);
  } catch (e) {
    const message = (e as Error)?.message ?? '';
    if (/network|failed to fetch|load failed|timeout|timed out/i.test(message)) return { ok: false, reason: 'failed' };
    return { ok: false, reason: 'invalid-code' };
  }
  markStepUpVerified(now);
  return { ok: true };
}
