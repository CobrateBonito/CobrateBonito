import { defineBackend } from '@aws-amplify/backend';
import { FunctionUrlAuthType, HttpMethod } from 'aws-cdk-lib/aws-lambda';
import { auth } from './auth/resource';
import { data } from './data/resource';
import { pey } from './functions/pey/resource';
import { peyWebhook } from './functions/pey-webhook/resource';
import { closeSignup } from './functions/close-signup/resource';
import { refreshAccounts } from './functions/refresh-accounts/resource';
import { register } from './functions/register/resource';
import { share } from './functions/share/resource';

const backend = defineBackend({ auth, data, pey, peyWebhook, register, share, closeSignup, refreshAccounts });

// Sprint 3 — autenticación reforzada (§6, §12): lo que defineAuth no expone
// va como override CDK sobre el cliente del user pool (ver docs/TOKENS.md).
// Sin esto, Cognito responde con LEGACY (distingue usuario existente de
// inexistente en recuperación) y las vigencias quedan sin declarar.
// Verificar tras el despliegue con describe-user-pool-client: debe mostrar
// ENABLED y las vigencias 60/60/30.
const { cfnUserPool, cfnUserPoolClient } = backend.auth.resources.cfnResources;
// Anti-enumeración (§6): con LEGACY, la recuperación devuelve
// UserNotFoundException cuando el correo no existe; con ENABLED devuelve
// la misma respuesta simulada que para una cuenta real.
cfnUserPoolClient.preventUserExistenceErrors = 'ENABLED';
// Política de tokens (§12), valores por defecto de Cognito fijados en código.
cfnUserPoolClient.accessTokenValidity = 60;
cfnUserPoolClient.idTokenValidity = 60;
cfnUserPoolClient.refreshTokenValidity = 30;
cfnUserPoolClient.tokenValidityUnits = { accessToken: 'minutes', idToken: 'minutes', refreshToken: 'days' };
// Política de contraseña (§5) fijada en código; hoy es el valor por defecto
// de Cognito y la app ya la refleja en la pantalla de cambio de contraseña.
cfnUserPool.policies = {
  passwordPolicy: {
    minimumLength: 8,
    requireLowercase: true,
    requireNumbers: true,
    requireSymbols: true,
    requireUppercase: true,
  },
};

// Sign-up is open: anyone can create their account (email + password, confirmed with a code sent by email).

// Three public Function URLs (authType NONE). Nothing here could be trimmed safely in this sprint — see docs/IAM-REVIEW.md.
// What each one is, who calls it, and why it must stay public:
//   - peyWebhook: Pey calls it when a CoDi payment lands. Pey cannot sign in with AWS credentials, so the URL has to
//     stay open; security comes from the webhook signature check in the handler, never from the URL being secret.
//   - register: the public signup page calls it from the browser (anonymous by design: the person joining a vaquita
//     has no account). It only registers people; it never charges or messages anyone. Rate-limited per IP and token.
//   - share: the page behind a WhatsApp link (payment code, receipt, or group page). Whoever receives the link opens
//     it, so there is no signed-in user to ask for. Rate-limited per link and per IP; a revoked or expired link
//     answers exactly like a dead one.
// None of the three takes AWS credentials from the caller, and none of them grants its caller any data access beyond
// what its own handler reads or writes through the schema-level `allow.resource(...)` rules in amplify/data/resource.ts.

// Pey needs a public URL to call. Security comes from the webhook signature check in the handler.
const url = backend.peyWebhook.resources.lambda.addFunctionUrl({
  authType: FunctionUrlAuthType.NONE,
});
// Public signup page calls this from the browser, so CORS is explicit.
// Each Amplify branch gets its own backend, and allows its own amplifyapp.com address
// (plus CORS_EXTRA_ORIGINS, comma separated, for a custom domain).
const branch = process.env.AWS_BRANCH;
const appId = process.env.AWS_APP_ID;
const origins = ['http://localhost:5173'];
if (branch && appId) {
  // Amplify turns every character that is not a letter, digit or hyphen in the branch name into a hyphen.
  origins.push(`https://${branch.replace(/[^a-zA-Z0-9-]/g, '-')}.${appId}.amplifyapp.com`);
}
// An origin is scheme + host only: a trailing slash or path (easy to paste by mistake) makes Lambda reject the whole deploy.
for (const o of (process.env.CORS_EXTRA_ORIGINS ?? '').split(',')) {
  const origin = o.trim().replace(/\/+$/, '');
  if (origin) origins.push(origin);
}
const registerUrl = backend.register.resources.lambda.addFunctionUrl({
  authType: FunctionUrlAuthType.NONE,
  cors: {
    allowedOrigins: origins,
    allowedMethods: [HttpMethod.GET, HttpMethod.POST],
    allowedHeaders: ['content-type'],
    maxAge: undefined,
  },
});
// The page behind a WhatsApp link (code to pay or receipt). Opened by whoever receives the link, so no CORS needed.
const shareUrl = backend.share.resources.lambda.addFunctionUrl({ authType: FunctionUrlAuthType.NONE });
backend.addOutput({ custom: { peyWebhookUrl: url.url, registerUrl: registerUrl.url, shareUrl: shareUrl.url } });
