import { defineFunction } from '@aws-amplify/backend';

// Closes the open signups whose time is up: counts who signed up, splits the total and creates their charges.
// Runs on a schedule; it never calls Pey or messages anyone.
export const closeSignup = defineFunction({
  name: 'close-signup',
  entry: './handler.ts',
  schedule: 'every 5m',
  timeoutSeconds: 60,
});
