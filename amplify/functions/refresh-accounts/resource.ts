import { defineFunction, secret } from '@aws-amplify/backend';

// Asks Pey again about the bank accounts that are still waiting to be activated, so people do not have to keep tapping
// "Revisar". It wakes up every minute; src/accountCheck.ts decides which accounts are due. Only reads from Pey.
export const refreshAccounts = defineFunction({
  name: 'refresh-accounts',
  entry: './handler.ts',
  schedule: 'every 1m',
  timeoutSeconds: 50,
  environment: {
    PEY_API_KEY: secret('PEY_API_KEY'),
    ALLOWED_CLABES: secret('ALLOWED_CLABES'),
  },
});
