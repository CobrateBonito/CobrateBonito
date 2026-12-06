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

// No self sign-up: every user is created by whoever runs the app (Cognito console).
backend.auth.resources.cfnResources.cfnUserPool.adminCreateUserConfig = { allowAdminCreateUserOnly: true };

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
