import React from 'react';
import ReactDOM from 'react-dom/client';
import { Amplify } from 'aws-amplify';
import { I18n } from 'aws-amplify/utils';
import { Authenticator, translations } from '@aws-amplify/ui-react';
import '@aws-amplify/ui-react/styles.css';
import outputs from '../amplify_outputs.json';
import App from './App';
import Inscripcion from './Inscripcion';
import favicon from './assets/favicon.png';
import { BrandMark } from './brand';
import './index.css';
import { showEnvironment } from './entorno';

function AuthLogo() {
  return (
    <header className="auth-brand">
      <BrandMark className="brandmark-lg" />
      <span className="wordmark-name">Cóbrate bonito</span>
    </header>
  );
}

I18n.putVocabularies(translations);
// The built-in Spanish uses "usted"; the whole app speaks to the person as "tú".
I18n.putVocabulariesForLanguage('es', {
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
  'Confirm TOTP Code': 'Escribe el código de tu app de autenticación',
  'Confirm': 'Confirmar',
  'Back to Sign In': 'Volver a iniciar sesión',
});
I18n.setLanguage('es');
// The browser's own "Please fill out this field." follows the browser language, not the page's: say it in Spanish.
document.addEventListener('invalid', (e) => {
  const f = e.target as HTMLInputElement;
  const v = f.validity;
  f.setCustomValidity(v.valueMissing ? 'Completa este campo.' : v.typeMismatch ? 'Escribe un valor válido.' : v.patternMismatch ? 'El formato no es correcto.' : v.tooShort ? 'Es demasiado corto.' : v.rangeUnderflow ? `El mínimo es ${f.min}.` : v.rangeOverflow ? `El máximo es ${f.max}.` : 'Revisa este campo.');
}, true);
document.addEventListener('input', (e) => { (e.target as HTMLInputElement).setCustomValidity?.(''); }, true);
document.documentElement.lang = 'es-MX';
document.title = 'Cóbrate bonito';
const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
if (icon) icon.href = favicon;

showEnvironment();
Amplify.configure(outputs);

// The signup QR opens /?i=TOKEN: a public page, no account, outside the login.
const signupToken = new URLSearchParams(location.search).get('i');
const registerUrl = (outputs as { custom?: { registerUrl?: string } }).custom?.registerUrl ?? '';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {signupToken ? (
      <Inscripcion token={signupToken} registerUrl={registerUrl} />
    ) : (
      <Authenticator components={{ Header: AuthLogo }}>{({ signOut }) => <App signOut={signOut} />}</Authenticator>
    )}
  </React.StrictMode>,
);
