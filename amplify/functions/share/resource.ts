import { defineFunction, secret } from '@aws-amplify/backend';

// Public page behind the link that is sent by WhatsApp (payment code, receipt, or a vaquita).
// A friend's own link can ask Pey for their CoDi QR. The key stays in Amplify secrets.
export const share = defineFunction({
  name: 'share',
  entry: './handler.ts',
  timeoutSeconds: 25,
  environment: {
    PEY_API_KEY: secret('PEY_API_KEY'),
    ALLOWED_CLABES: secret('ALLOWED_CLABES'),
  },
});
