import { defineAuth } from '@aws-amplify/backend';

// Email + password sign-in for the collector (the person who charges).
export const auth = defineAuth({
  loginWith: { email: true },
  // Two-step verification with an authenticator app is optional: each person turns it on in «Más opciones» → «Seguridad».
  multifactor: { mode: 'OPTIONAL', totp: true },
});
