// Optional two-step verification with an authenticator app (TOTP). Off by default; the organizer can turn it on or off here.
import { useEffect, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import { fetchMFAPreference, fetchUserAttributes, setUpTOTP, updateMFAPreference, verifyTOTPSetup } from 'aws-amplify/auth';
import { Alert, Choice, Field, IcoCheck, Title } from './ui';
import { cleanCode } from './totp';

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
    </section>
  );
}
