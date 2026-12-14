import type { LambdaFunctionURLHandler } from 'aws-lambda';
import { Webhook } from 'standardwebhooks';
import { Amplify } from 'aws-amplify';
import { generateClient } from 'aws-amplify/data';
import { getAmplifyDataClientConfig } from '@aws-amplify/backend/function/runtime';
import { env } from '$amplify/env/pey-webhook';
import type { Schema } from '../../data/resource';
import { applyPayment } from '../../../src/payments';
import { accountsToActivate } from '../../../src/accountCheck';
import { listAll } from '../../../src/listAll';

const reply = (statusCode: number, body: string) => ({ statusCode, body });

export const handler: LambdaFunctionURLHandler = async (event) => {
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body ?? '', 'base64').toString('utf8')
    : (event.body ?? '');

  // Only a correctly signed request counts. Anything else is rejected before touching data.
  let payload: any;
  try {
    const headers = {
      'webhook-id': event.headers['webhook-id'] ?? '',
      'webhook-timestamp': event.headers['webhook-timestamp'] ?? '',
      'webhook-signature': event.headers['webhook-signature'] ?? '',
    };
    // A pasted secret often carries stray spaces or a newline.
    const secret = (env.PEY_WEBHOOK_SECRET ?? '').trim();
    if (!secret) return reply(500, 'webhook secret not configured');
    payload = new Webhook(secret).verify(raw, headers);
  } catch (e) {
    // The library message names the failure (e.g. no matching signature) and never contains the secret.
    console.warn('rejected notice:', (e as Error).message);
    return reply(401, 'invalid signature: ' + (e as Error).message);
  }

  const evt = payload?.data ?? payload; // tolerate both wrapped and flat shapes
  const type: string = payload?.type ?? evt?.type ?? '';
  const accountNotice = type === 'bank.account.updated';
  if (!accountNotice && !/payment_received$/.test(type)) { console.warn('ignored notice of type', String(type).slice(0, 80)); return reply(200, 'ignored'); }

  const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(env);
  Amplify.configure(resourceConfig, libraryOptions);
  const client = generateClient<Schema>({ authMode: 'iam' });

  // Pey sends this only when a bank account becomes active.
  if (accountNotice) {
    if (evt.codiStatus !== 'ACTIVE') return reply(200, 'ignored');
    const all = await listAll<Schema['Account']['type']>((o) => client.models.Account.list(o));
    const found = accountsToActivate(all, evt.bankAccountId, evt.clabe);
    if (!found.length) console.warn('active account without a matching record', evt.bankAccountId ?? 'no id'); // ids only
    for (const acc of found) {
      const done = await client.models.Account.update({ id: acc.id, codiStatus: 'ACTIVE', errorMessage: null, lastCheckedAt: new Date().toISOString() });
      if (done.errors?.length) { console.error('account not saved', acc.id, done.errors[0]?.message); return reply(500, 'not saved'); }
    }
    return reply(200, 'ok');
  }

  const transactionId: string | undefined = evt.transactionId;
  const qrId: string | undefined = evt.codiQrId; // QR payments carry the QR id
  const chargeId: string | undefined = evt.metadata?.chargeId;
  let charge = chargeId ? (await client.models.Charge.get({ id: chargeId })).data : null;
  for (const key of [transactionId, qrId]) {
    if (charge || !key) continue;
    charge = (await client.models.Charge.listChargeByTransactionId({ transactionId: key })).data[0] ?? null;
  }
  if (!charge) {
    console.warn('payment without a matching charge', transactionId ?? qrId ?? 'no id'); // ids only, to reconcile by hand
    return reply(200, 'no matching charge'); // ack so Pey does not retry forever
  }

  const paidAt = evt.datePaid ? new Date(Number(evt.datePaid) * 1000).toISOString() : new Date().toISOString();
  const outcome = applyPayment(charge, { transactionId, qrId, amount: Number(evt.amount) || undefined, paidAt });
  if (outcome.kind === 'same') return reply(200, 'already recorded'); // idempotent
  if (outcome.kind === 'extra') console.warn('second payment for charge', charge.id, outcome.patch.extraTx);
  const saved = await client.models.Charge.update({ id: charge.id, ...outcome.patch });
  // Not saved: answer with an error so Pey sends it again.
  if (saved.errors?.length) { console.error('payment not saved', charge.id, saved.errors[0]?.message); return reply(500, 'not saved'); }
  return reply(200, 'ok');
};
