import type { Handler } from 'aws-lambda';
import { Amplify } from 'aws-amplify';
import { generateClient } from 'aws-amplify/data';
import { getAmplifyDataClientConfig } from '@aws-amplify/backend/function/runtime';
import { env } from '$amplify/env/refresh-accounts';
import type { Schema } from '../../data/resource';
import { isAllowed, isPeyId } from '../pey/allowed';
import { listAll } from '../../../src/listAll';
import { checkDue } from '../../../src/accountCheck';

const PEY = 'https://api.pey.mx';
const apiKey = () => (env.PEY_API_KEY ?? '').trim().replace(/^Bearer\s+/i, '');

export const handler: Handler = async () => {
  const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(env);
  Amplify.configure(resourceConfig, libraryOptions);
  const client = generateClient<Schema>({ authMode: 'iam' });
  const now = Date.now();

  const accounts = await listAll<Schema['Account']['type']>((o) => client.models.Account.list(o));
  // Only accounts already sent to Pey and not finished (ACTIVE and ERROR are final).
  const waiting = accounts.filter((a) => a.peyId && a.codiStatus !== 'ACTIVE' && a.codiStatus !== 'ERROR');
  for (const acc of waiting) {
    const since = Date.parse(acc.registeredAt ?? acc.createdAt ?? '');
    if (!Number.isFinite(since)) continue;
    const last = acc.lastCheckedAt ? Date.parse(acc.lastCheckedAt) : NaN;
    if (!checkDue(since, Number.isFinite(last) ? last : null, now)) continue;
    try {
      if (!isPeyId(acc.peyId)) continue;
      const res = await fetch(`${PEY}/bank-account/${acc.peyId}`, {
        headers: { Authorization: `Bearer ${apiKey()}`, 'Content-Type': 'application/json' },
      });
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok) { console.error('pey check failed', acc.id, res.status); continue; }
      if (json.clabe !== acc.clabe || !isAllowed(json.clabe, env.ALLOWED_CLABES)) { console.error('clabe not authorized', acc.id); continue; }
      const { errors } = await client.models.Account.update({
        id: acc.id,
        codiStatus: json.codiStatus,
        errorMessage: json.errorMessage ?? null,
        lastCheckedAt: new Date(now).toISOString(),
      });
      if (errors?.length) console.error('account update failed', acc.id, errors[0]?.message);
      else console.log('account checked', acc.id, json.codiStatus);
    } catch (e) {
      console.error('account check error', acc.id, (e as Error).message); // one account failing never stops the rest
    }
  }
};
