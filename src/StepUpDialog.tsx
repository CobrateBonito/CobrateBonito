// The step-up dialog: asks for the 6-digit code Cognito sent to the account email and only
// then lets the sensitive action run. The pure logic (what counts as verified, for how long) is
// in stepUp.ts; this file is the UI around it, plus the real Amplify calls.
//
// Reuse: the dialog is self-contained (label in, verified/cancel out), so a screen that needs a
// step-up of its own — for example turning off two-step verification in Security.tsx — can render
// <StepUpDialog> directly instead of going through the App hook below. Do not reuse the hook's
// pending action across screens: it belongs to the screen that asked.
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { confirmUserAttribute, sendUserAttributeVerificationCode } from 'aws-amplify/auth';
import { Alert, Choice, Field, IcoCheck, Title } from './ui';
import { cleanCode } from './totp';
import { runIfStepUpFresh, sendStepUpCode, verifyStepUpCode, type StepUpAuth } from './stepUp.ts';

/** The real Cognito calls behind a step-up (see stepUp.ts for what they verify, and what not). */
export const defaultStepUpAuth: StepUpAuth = {
  sendCode: () => sendUserAttributeVerificationCode({ userAttributeKey: 'email' }).then(() => undefined),
  verifyCode: (code) => confirmUserAttribute({ userAttributeKey: 'email', confirmationCode: code }).then(() => undefined),
};

/**
 * Asks for the code before a sensitive action. `action` is a short phrase ("eliminar la cuenta")
 * that completes "Para …, te mandamos un código…". The code is sent when the dialog opens;
 * `onVerified` only runs after Cognito accepted a code, and `onCancel` runs nothing at all.
 */
export function StepUpDialog({ action, auth = defaultStepUpAuth, onVerified, onCancel }: {
  action: string;
  auth?: StepUpAuth;
  onVerified: () => void;
  onCancel: () => void;
}) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [codeInvalid, setCodeInvalid] = useState(false);
  const [sending, setSending] = useState(true);
  const [busy, setBusy] = useState(false);
  const sentRef = useRef(false);
  const codeRef = useRef<HTMLInputElement>(null);

  // The dialog replaces the screen: the focus goes straight to the code field when it opens.
  useEffect(() => { codeRef.current?.focus(); }, []);

  async function send() {
    setSending(true);
    setError('');
    setCodeInvalid(false);
    const r = await sendStepUpCode(auth);
    setSending(false);
    if (!r.ok) setError('No se pudo mandar el código. Intenta de nuevo en un momento.');
  }

  // The code goes out when the dialog opens, so the person is not asked to wait for it.
  useEffect(() => {
    if (sentRef.current) return;
    sentRef.current = true;
    void send();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function confirm(e: FormEvent) {
    e.preventDefault();
    const digits = cleanCode(code);
    if (digits.length !== 6) { setError('Escribe los 6 números que llegaron a tu correo.'); setCodeInvalid(true); return; }
    setBusy(true);
    setError('');
    setCodeInvalid(false);
    const r = await verifyStepUpCode(auth, code);
    setBusy(false);
    if (!r.ok) {
      setError(r.reason === 'invalid-code'
        ? 'Ese código no coincide. Revisa que sea el más reciente e inténtalo de nuevo.'
        : 'No se pudo comprobar el código. Revisa tu conexión e inténtalo de nuevo.');
      setCodeInvalid(true);
      return;
    }
    onVerified();
  }

  return (
    // data-noguard: typing a code is not a form worth a "leave without saving?" warning.
    <section className="stack" data-noguard>
      <Title kicker="Acción protegida">Confirma que eres tú</Title>
      <p className="lead">Para {action}, te mandamos un código de 6 números al correo con el que entras. Escríbelo aquí. Si cancelas, la acción no se hace.</p>
      {error && !codeInvalid ? <Alert>{error}</Alert> : null}
      <form className="stack" onSubmit={(e) => { void confirm(e); }}>
        <Field label="Código del correo" error={codeInvalid ? error : undefined}><input ref={codeRef} value={code} onChange={(e) => { setCode(e.target.value); setCodeInvalid(false); }} inputMode="numeric" autoComplete="one-time-code" /></Field>
        <Choice primary type="submit" icon={<IcoCheck />} label={busy ? 'Un momento…' : 'Confirmar'} />
      </form>
      <Choice label={sending ? 'Mandando el código…' : 'Mandar el código otra vez'} onClick={() => { void send(); }} />
      <Choice label="Cancelar" onClick={onCancel} />
    </section>
  );
}

/**
 * One pending sensitive action for the whole app. `requestStepUp(label, run)` runs `run` at once
 * when a step-up passed recently, and otherwise opens the dialog; the dialog runs `run` only
 * after Cognito accepted a code. Render `stepUpDialog` above the screens and hide them while
 * `stepUpPending` so nothing else can be tapped meanwhile. Call `cancelStepUp` when navigating
 * away: leaving abandons the pending action instead of running it later.
 */
export function useStepUp(auth: StepUpAuth = defaultStepUpAuth) {
  const [pending, setPending] = useState<{ label: string; run: () => void } | null>(null);

  const requestStepUp = useCallback((label: string, run: () => void) => {
    if (runIfStepUpFresh(run)) return;
    setPending({ label, run });
  }, []);

  const cancelStepUp = useCallback(() => setPending(null), []);

  const stepUpDialog = pending ? (
    <StepUpDialog
      action={pending.label}
      auth={auth}
      onVerified={() => { const { run } = pending; setPending(null); run(); }}
      onCancel={() => setPending(null)}
    />
  ) : null;

  return { stepUpDialog, requestStepUp, cancelStepUp, stepUpPending: !!pending };
}
