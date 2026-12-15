import React from 'react';
import ReactDOM from 'react-dom/client';
import { Amplify } from 'aws-amplify';
import { I18n } from 'aws-amplify/utils';
import { Authenticator, translations } from '@aws-amplify/ui-react';
import '@aws-amplify/ui-react/styles.css';
import outputs from '../amplify_outputs.json';
import App from './App';
import Inscripcion from './Inscripcion';
import { LoginLegal } from './LoginLegal';
import favicon from './assets/favicon.png';
import { BrandMark } from './brand';
import './index.css';
// Sprint 5 L4 (voz guía): el módulo aplica data-contrast / data-text en la raíz al cargarse,
// antes de renderizar, para que no parpadee la vista guardada.
import './a11y';
import { showEnvironment } from './entorno';
import { applyVista, loadVista } from './vista';

function AuthLogo() {
  return (
    <header className="auth-brand">
      <BrandMark className="brandmark-lg" />
      <span className="wordmark-name">Cóbrate bonito</span>
      <p className="lead">Reparte gastos, organiza vaquitas y cobra con CoDi.</p>
    </header>
  );
}

I18n.putVocabularies(translations);
// The built-in Spanish uses "usted"; the whole app speaks to the person as "tú".
I18n.putVocabulariesForLanguage('es', {
  Email: 'Correo',
  'Enter your Email': 'Escribe tu correo',
  'Enter your email': 'Escribe tu correo',
  'Enter your Password': 'Escribe tu contraseña',
  'Enter your code': 'Escribe el código',
  'Forgot your password?': '¿Olvidaste tu contraseña?',
  'Reset your password': 'Restablece tu contraseña',
  'Reset your Password': 'Restablece tu contraseña',
  'Please confirm your Password': 'Confirma tu contraseña',
  'Sign In': 'Iniciar sesión',
  'Sign in': 'Iniciar sesión',
  'Create Account': 'Crear cuenta',
  'Show password': 'Mostrar contraseña',
  'Hide password': 'Ocultar contraseña',
  // The show-password button's own texts are missing from the built-in Spanish dictionary.
  // The entries for 'Show password' / 'Hide password' above do not reach the button either:
  // it reads hard-coded English defaults, so its labels are set per field through `formFields`
  // below. These two stay here so the words exist in Spanish wherever the library looks them up.
  'Password is hidden': 'La contraseña está oculta',
  'Password is shown': 'La contraseña está visible',
  // §5: the forced new-password screen is titled "Crea una contraseña nueva".
  // The standalone change-password route is not used anywhere in the app.
  'Change Password': 'Crea una contraseña nueva',
  // The sign-in code screen says "TOTP" by default, a word few people know: say what to do instead.
  'Confirm TOTP Code': 'Escribe el código de tu app de autenticación',
  // Password recovery: the same words whether or not the email has an account (the pool answers the same way,
  // see amplify/backend.ts), in "tú", and with the limit explained instead of a technical message.
  'Attempt limit exceeded, please try after some time.': 'Espera unos minutos antes de pedir otro código.',
  'Username/client id combination not found.': 'No pudimos completar la solicitud. Revisa tu correo e inténtalo de nuevo.',
  // The code screen at sign-in (authenticator app) and other Cognito messages that arrive in English.
  'Invalid code received for user': 'El código no es válido. Revisa tu app de autenticación e inténtalo de nuevo.',
  'Invalid session for the user, session is expired.': 'Tu acceso venció. Vuelve a iniciar sesión.',
  'Password attempts exceeded': 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.',
  'User does not exist.': 'Correo o contraseña incorrectos.',
  'Incorrect username or password.': 'Correo o contraseña incorrectos.',
  'Invalid verification code provided, please try again.': 'Ese código no es correcto o ya venció. Si hace falta, pide uno nuevo.',
  'Invalid code provided, please request a code again.': 'Ese código no es correcto o ya venció. Pide uno nuevo.',
  'Your code is on the way. To log in, enter the code we emailed to': 'El código está en camino. Escríbelo aquí; revisa también tu correo no deseado. Enviado a',
  'Setup TOTP': 'Configura tu app de autenticación',
  'Authenticator App (TOTP)': 'App de autenticación',
  Code: 'Código de 6 números',
  'Code *': 'Código de 6 números *',
});

// The password eye button reads its labels from hard-coded English defaults ("Password is hidden",
// "Password is shown", "Show password"), not from the I18n dictionary, so they are passed to every
// password field through `formFields`: the Authenticator spreads each field's options into its
// PasswordField, which forwards these three props to the show-password button.
const passwordFieldLabels = {
  passwordIsHiddenLabel: 'La contraseña está oculta',
  passwordIsShownLabel: 'La contraseña está visible',
  showPasswordButtonLabel: 'Mostrar contraseña',
};
type AuthenticatorFormFields = React.ComponentProps<typeof Authenticator>['formFields'];
// The password props below reach the field at run time, but the library's types do not list them.
const authFormFields = {
  signIn: { password: { ...passwordFieldLabels } },
  signUp: { password: { ...passwordFieldLabels }, confirm_password: { ...passwordFieldLabels } },
  forceNewPassword: { password: { ...passwordFieldLabels }, confirm_password: { ...passwordFieldLabels } },
  confirmResetPassword: { password: { ...passwordFieldLabels }, confirm_password: { ...passwordFieldLabels } },
};
I18n.setLanguage('es');
// The browser's own "Please fill out this field." follows the browser language, not the page's: say it in Spanish.
document.addEventListener('invalid', (e) => {
  const f = e.target as HTMLInputElement;
  const v = f.validity;
  f.setCustomValidity(v.valueMissing ? 'Completa este campo.' : v.typeMismatch ? 'Escribe un valor válido.' : v.patternMismatch ? 'El formato no es correcto.' : v.tooShort ? 'Es demasiado corto.' : v.rangeUnderflow ? `El mínimo es ${f.min}.` : v.rangeOverflow ? `El máximo es ${f.max}.` : 'Revisa este campo.');
}, true);
document.addEventListener('input', (e) => { (e.target as HTMLInputElement).setCustomValidity?.(''); }, true);
document.documentElement.lang = 'es-MX';
// La vista guardada se pone en la raíz antes de renderizar, para no parpadear
// con la completa al abrir con la simplificada guardada.
applyVista(loadVista());
document.title = 'Cóbrate bonito';
const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
if (icon) icon.href = favicon;

showEnvironment();
Amplify.configure(outputs);

// The signup QR opens /?i=TOKEN: a public page, no account, outside the login.
const signupToken = new URLSearchParams(location.search).get('i');
const registerUrl = (outputs as { custom?: { registerUrl?: string } }).custom?.registerUrl ?? '';
const shareFnUrl = (outputs as { custom?: { shareUrl?: string } }).custom?.shareUrl ?? '';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {signupToken ? (
      <Inscripcion token={signupToken} registerUrl={registerUrl} shareUrl={shareFnUrl} />
    ) : (
      <Authenticator formFields={authFormFields as unknown as AuthenticatorFormFields} components={{ Header: AuthLogo, Footer: LoginLegal }}>{({ signOut }) => <App signOut={signOut} />}</Authenticator>
    )}
  </React.StrictMode>,
);
