// Optional two-step verification with an authenticator app (TOTP). Off by default; the organizer can turn it on or off here.
import { useEffect, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import { fetchMFAPreference, fetchUserAttributes, setUpTOTP, signOut, updateMFAPreference, updatePassword, verifyTOTPSetup } from 'aws-amplify/auth';
import { Alert, Choice, Field, IcoCheck, IcoKey, IcoOut, IcoRing, Title } from './ui';
import { cleanCode } from './totp';
import { passwordRequirements } from './passwordPolicy';

type Step = 'loading' | 'off' | 'setup' | 'on' | 'confirm-off';

export function Security() {
  const [step, setStep] = useState<Step>('loading');
  const [qr, setQr] = useState('');
  const [secret, setSecret] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchMFAPreference()
      .then((p) => { if (alive) setStep(p.enabled?.includes('TOTP') ? 'on' : 'off'); })
      .catch(() => { if (alive) { setError('No se pudo revisar tu seguridad. Revisa tu conexión e inténtalo de nuevo.'); setStep('off'); } });
    return () => { alive = false; };
  }, []);

  async function start() {
    setBusy(true); setError(''); setNote('');
    try {
      const details = await setUpTOTP();
      const email = (await fetchUserAttributes()).email ?? 'cuenta';
      const uri = details.getSetupUri('Cóbrate bonito', email).toString();
      setSecret(details.sharedSecret);
      setQr(await QRCode.toDataURL(uri, { margin: 1, width: 240 }));
      setCode('');
      setStep('setup');
    } catch {
      setError('No se pudo preparar la verificación. Inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  async function confirm(e: FormEvent) {
    e.preventDefault();
    const digits = cleanCode(code);
    if (digits.length !== 6) { setError('Escribe los 6 números que muestra tu app.'); return; }
    setBusy(true); setError('');
    try {
      await verifyTOTPSetup({ code: digits });
      await updateMFAPreference({ totp: 'PREFERRED' });
      setStep('on');
      setNote('Listo. Desde ahora, al entrar te pediremos el código de tu app.');
    } catch {
      setError('Ese código no coincide. Revisa que sea el más reciente e inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true); setError('');
    try {
      await updateMFAPreference({ totp: 'DISABLED' });
      setStep('off');
      setNote('Verificación en dos pasos desactivada.');
    } catch {
      setError('No se pudo desactivar. Inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  // Cambio de contraseña (Auth-04, doc §6 y §12): al guardar, updatePassword
  // cambia la contraseña y signOut({ global: true }) revoca los refresh tokens
  // de todas las sesiones, incluida esta. Amplify no expone cómo revocar solo
  // las demás sesiones: el cierre global es la única revocación desde el cliente.
  // Los access tokens ya emitidos siguen válidos como mucho una hora, hasta que
  // caduquen (ver docs/TOKENS.md).
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNew, setPwNew] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [pwError, setPwError] = useState('');
  /** Which password field the error belongs to; null when it is about the form, not one field. */
  const [pwErrorField, setPwErrorField] = useState<'current' | 'new' | 'confirm' | null>(null);
  const [pwNote, setPwNote] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  /** Show/hide for each password field, in Spanish (§10: show/hide texts fully localized). */
  const [pwShown, setPwShown] = useState({ current: false, next: false, confirm: false });
  const togglePwShown = (which: 'current' | 'next' | 'confirm') => setPwShown((s) => ({ ...s, [which]: !s[which] }));
  const pwToggle = (which: 'current' | 'next' | 'confirm') => (
    <button type="button" className="pw-toggle" aria-pressed={pwShown[which]} onClick={() => togglePwShown(which)}>
      {pwShown[which] ? 'Ocultar' : 'Mostrar'}
    </button>
  );
  /** Typing again clears a stale password error: the person is already fixing it. */
  const clearPwError = () => { setPwError(''); setPwErrorField(null); };
  // Cierre global de sesión, independiente del cambio de contraseña.
  const [globalAsking, setGlobalAsking] = useState(false);
  const [globalBusy, setGlobalBusy] = useState(false);
  const [globalError, setGlobalError] = useState('');

  const pwRules = passwordRequirements(pwNew);
  const pwReady = pwCurrent.length > 0 && pwRules.every((r) => r.met) && pwNew !== pwCurrent && pwNew === pwConfirm && pwConfirm.length > 0;

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    if (!pwRules.every((r) => r.met)) { setPwError('La contraseña nueva todavía no cumple todos los requisitos.'); setPwErrorField('new'); return; }
    if (pwNew === pwCurrent) { setPwError('La contraseña nueva debe ser distinta de la actual.'); setPwErrorField('new'); return; }
    if (pwNew !== pwConfirm) { setPwError('La contraseña nueva y su repetición no coinciden.'); setPwErrorField('confirm'); return; }
    setPwBusy(true); setPwError(''); setPwErrorField(null); setPwNote('');
    try {
      await updatePassword({ oldPassword: pwCurrent, newPassword: pwNew });
    } catch (err) {
      const name = (err as { name?: string }).name;
      setPwError(
        name === 'NotAuthorizedException' ? 'La contraseña actual no coincide.'
        : name === 'InvalidPasswordException' ? 'La contraseña nueva no cumple los requisitos del servidor.'
        : name === 'LimitExceededException' ? 'Demasiados intentos. Espera un momento e inténtalo de nuevo.'
        : 'No se pudo cambiar la contraseña. Inténtalo de nuevo.',
      );
      setPwErrorField(name === 'NotAuthorizedException' ? 'current' : name === 'InvalidPasswordException' ? 'new' : null);
      setPwBusy(false);
      return;
    }
    // La contraseña ya cambió. Sin revocación, los refresh tokens seguirían
    // válidos aunque la contraseña ya no sea la misma. Si el cierre falla,
    // la contraseña quedó cambiada y se avisa para cerrar sesión a mano.
    try {
      await signOut({ global: true });
    } catch {
      setPwNote('Contraseña actualizada, pero no se pudieron cerrar las demás sesiones. Sal de tu cuenta y vuelve a entrar con la contraseña nueva.');
      setPwCurrent(''); setPwNew(''); setPwConfirm('');
      setPwBusy(false);
    }
    // Si el cierre global funcionó, el Authenticator vuelve a la pantalla de
    // acceso; no hay nada más que mostrar aquí.
  }

  async function signOutEverywhere() {
    setGlobalBusy(true); setGlobalError('');
    try {
      await signOut({ global: true });
    } catch {
      setGlobalError('No se pudo cerrar sesión en todos los dispositivos. Inténtalo de nuevo.');
      setGlobalBusy(false);
    }
  }

  return (
    // data-noguard: a 6-digit code is not worth a "leave without saving?" warning.
    <section className="stack" data-noguard>
      <Title kicker="Tu cuenta">Seguridad</Title>
      {error ? <Alert>{error}</Alert> : null}
      {note ? <p className="note" role="status"><IcoCheck /><span>{note}</span></p> : null}
      {step === 'loading' ? <p className="lead">Un momento…</p> : null}
      {step === 'off' ? (
        <>
          <p className="lead">Verificación en dos pasos: además de tu contraseña, al entrar escribes un código de 6 números de una app como Google Authenticator o Microsoft Authenticator. Es opcional.</p>
          <Choice primary icon={<IcoCheck />} label={busy ? 'Un momento…' : 'Activar verificación en dos pasos'} onClick={() => { void start(); }} />
        </>
      ) : null}
      {step === 'setup' ? (
        <form className="stack" onSubmit={(e) => { void confirm(e); }}>
          <p className="lead">1. En tu app de autenticación elige «Agregar cuenta» y escanea este código.</p>
          {qr ? <img className="qr" src={qr} alt="Código QR para tu app de autenticación" width={240} height={240} /> : null}
          <p className="hint">Si no puedes escanear, escribe esta clave en la app: <strong>{secret}</strong></p>
          <p className="lead">2. Escribe aquí los 6 números que te muestra.</p>
          <Field label="Código de 6 números"><input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" /></Field>
          <Choice primary type="submit" icon={<IcoCheck />} label={busy ? 'Un momento…' : 'Confirmar y activar'} />
        </form>
      ) : null}
      {step === 'on' ? (
        <>
          <p className="lead">La verificación en dos pasos está activada.</p>
          <Choice label="Desactivar" hint="Volverás a entrar solo con tu contraseña" onClick={() => setStep('confirm-off')} />
        </>
      ) : null}
      {step === 'confirm-off' ? (
        <>
          <Alert>Tu cuenta quedará protegida solo por tu contraseña. ¿Desactivar la verificación en dos pasos?</Alert>
          <Choice danger label={busy ? 'Un momento…' : 'Sí, desactivar'} onClick={() => { void turnOff(); }} />
          <Choice label="No, dejarla activada" onClick={() => setStep('on')} />
        </>
      ) : null}
      <h2 className="ask">Cambiar contraseña</h2>
      <p className="lead">Al guardar, tu sesión se cerrará en todos tus dispositivos y volverás a entrar con la contraseña nueva.</p>
      <form className="stack" onSubmit={(e) => { void changePassword(e); }}>
        <Field label="Contraseña actual" error={pwErrorField === 'current' ? pwError : undefined} after={pwToggle('current')}><input type={pwShown.current ? 'text' : 'password'} value={pwCurrent} onChange={(e) => { setPwCurrent(e.target.value); clearPwError(); }} autoComplete="current-password" /></Field>
        <Field label="Contraseña nueva" error={pwErrorField === 'new' ? pwError : undefined} describedBy="pw-reqs" hint={pwNew.length > 0 && pwNew === pwCurrent ? 'La contraseña nueva debe ser distinta de la actual.' : undefined} after={pwToggle('next')}><input type={pwShown.next ? 'text' : 'password'} value={pwNew} onChange={(e) => { setPwNew(e.target.value); clearPwError(); }} autoComplete="new-password" /></Field>
        <ul className="plain" id="pw-reqs" aria-label="Requisitos de la contraseña nueva">
          {pwRules.map((r) => (
            <li key={r.id}><span>{r.met ? <IcoCheck /> : <IcoRing />} {r.label}</span></li>
          ))}
        </ul>
        <Field label="Repite la contraseña nueva" error={pwErrorField === 'confirm' ? pwError : undefined} hint={pwConfirm.length > 0 && pwNew !== pwConfirm ? 'La repetición no coincide con la contraseña nueva.' : undefined} after={pwToggle('confirm')}><input type={pwShown.confirm ? 'text' : 'password'} value={pwConfirm} onChange={(e) => { setPwConfirm(e.target.value); clearPwError(); }} autoComplete="new-password" /></Field>
        {pwError && !pwErrorField ? <Alert>{pwError}</Alert> : null}
        {pwNote ? <p className="note" role="status"><IcoCheck /><span>{pwNote}</span></p> : null}
        <Choice primary type="submit" icon={<IcoKey />} label={pwBusy ? 'Un momento…' : 'Guardar y cerrar mis sesiones'} disabled={pwBusy || !pwReady} />
      </form>
      <h2 className="ask">Sesiones en otros dispositivos</h2>
      <p className="lead">Si perdiste un dispositivo o crees que alguien más entró a tu cuenta, cierra tu sesión en todos los dispositivos a la vez.</p>
      <p className="hint">Se revocan los tokens de refresco de todas tus sesiones. Las sesiones ya abiertas en otros dispositivos seguirán válidas como mucho una hora, hasta que caduque su token de acceso.</p>
      {globalError ? <Alert>{globalError}</Alert> : null}
      {globalAsking ? (
        <>
          <Alert>Se cerrará tu sesión en este dispositivo y en todos los demás. Para entrar otra vez necesitarás tu correo y tu contraseña.</Alert>
          <Choice danger icon={<IcoOut />} label={globalBusy ? 'Un momento…' : 'Sí, cerrar en todos los dispositivos'} onClick={() => { void signOutEverywhere(); }} />
          <Choice label="No, quedarme" onClick={() => setGlobalAsking(false)} />
        </>
      ) : (
        <Choice icon={<IcoOut />} label="Cerrar sesión en todos los dispositivos" onClick={() => setGlobalAsking(true)} />
      )}
    </section>
  );
}
