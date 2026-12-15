import type { LambdaFunctionURLHandler } from 'aws-lambda';
import { createHash } from 'node:crypto';
import { Amplify } from 'aws-amplify';
import { generateClient } from 'aws-amplify/data';
import { getAmplifyDataClientConfig } from '@aws-amplify/backend/function/runtime';
import { env } from '$amplify/env/register';
import type { Schema } from '../../data/resource';
import { TEL10, overflowIds, takesPlaceByStatus } from '../../../src/places';
import { isEmblemId, pickEmblems } from '../../../src/emblems';
import { legacyPlan, parsePlans } from '../../../src/plans';
import { listAll } from '../../../src/listAll';
import { GROUP_MARGIN_MS } from '../../../src/groupLink';
import { advanceCharge, firstMonth, firstPayment, groupPlan, missingCharges } from '../../../src/group';
import { acceptJoin, chargeRows, fullEquation, parseVaquita, scheduleLabel, signupState, todayMx, whenLabel } from '../../../src/vaquita';

// Public join. A person who accepts is added straight away: no approval queue.
// A vaquita also gets one pending charge per installment. Nothing here calls Pey.

const json = (statusCode: number, body: unknown) => ({
  statusCode,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

const PER_TOKEN_PER_HOUR = 40;
const PER_IP_PER_HOUR = 6;

type Client = ReturnType<typeof generateClient<Schema>>;

/** A GraphQL call that fails returns errors instead of throwing; turn that into a real error with its message. */
function must<T>(res: { data: T | null; errors?: readonly { message: string }[] }, what: string): T {
  if (res.errors?.length || res.data == null) throw new Error(`${what}: ${res.errors?.[0]?.message ?? 'sin datos'}`);
  return res.data;
}

/** End of the current hour window (UTC), as ISO: every counter key carries its hour, and this is when it stops counting. */
const windowEndIso = () => new Date(Math.floor(Date.now() / 3600000) * 3600000 + 3600000).toISOString();

/** Counts one attempt in a stored counter (survives cold starts). Returns false when over the limit. */
async function allow(client: Client, key: string, max: number): Promise<boolean> {
  const { data } = await client.models.RegAttempt.get({ key });
  // A row past its window does not count: start over instead of carrying the old count into the new hour.
  const expired = !!data?.expiresAt && Date.parse(data.expiresAt) <= Date.now();
  const count = !data || expired ? 0 : data.count;
  if (count >= max) return false;
  const expiresAt = windowEndIso();
  if (data) await client.models.RegAttempt.update({ key, count: count + 1, expiresAt });
  else await client.models.RegAttempt.create({ key, count: 1, expiresAt });
  return true;
}

const everyPerson = (client: Client) => listAll<Schema['Person']['type']>((o) => client.models.Person.list(o));

export const handler: LambdaFunctionURLHandler = async (event) => {
  const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(env);
  Amplify.configure(resourceConfig, libraryOptions);
  const client = generateClient<Schema>({ authMode: 'iam' });

  const method = event.requestContext.http.method;
  const ip = event.requestContext.http.sourceIp ?? 'unknown';
  const ipKey = createHash('sha256').update(ip).digest('hex').slice(0, 16);
  const hour = new Date().toISOString().slice(0, 13);

  try {
    let token = '';
    let body: { name?: unknown; tel?: unknown; helpers?: unknown; consent?: unknown; emblem?: unknown; photo?: unknown; photoConsent?: unknown; sendTo?: unknown; accept?: unknown; startNow?: unknown } = {};
    if (method === 'GET') {
      token = event.queryStringParameters?.token ?? '';
    } else if (method === 'POST') {
      const parsed = JSON.parse(event.body ?? '{}') as { token?: unknown } & typeof body;
      token = typeof parsed.token === 'string' ? parsed.token : '';
      body = parsed;
    } else {
      return json(405, { status: 'error' });
    }
    if (token.length < 20 || token.length > 100) return json(200, { status: 'closed' });

    // Limits first, so guessing tokens or flooding the form is slow and cheap for us.
    if (!(await allow(client, `ip:${ipKey}:${hour}`, method === 'GET' ? 30 : PER_IP_PER_HOUR))) return json(200, { status: 'limit' });

    const found = await client.models.Project.listProjectByToken({ token });
    const project = found.data[0];
    if (!project || !project.owner) return json(200, { status: 'closed' });

    // Rows saved before projects existed belong to the collector's oldest project.
    const mineProjects = (await listAll<Schema['Project']['type']>((o) => client.models.Project.list(o))).filter((x) => x.owner === project.owner);
    const oldest = [...mineProjects].sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''))[0];
    const inProject = (p: Schema['Person']['type']) => p.owner === project.owner && (p.projectId ? p.projectId === project.id : oldest?.id === project.id);
    const people = (await everyPerson(client)).filter(inProject);
    const taking = people.filter((p) => takesPlaceByStatus(p.status));
    const full = project.capacity > 0 && taking.length >= project.capacity;

    // Pictures already held, so the page only offers free ones. Nothing about who holds them.
    const taken = people.filter((p) => p.status !== 'RELEASED' && p.emblem).map((p) => p.emblem as string);
    // What the project charges, shown before the person decides: amounts and timing only (never the account).
    const saved = parsePlans(project.plansJson);
    const plans = (saved.length ? saved : legacyPlan(project.monthlyAmount, project.monthlyConcept, project.accountId, new Date()))
      .map((p) => ({ concept: p.concept, amount: p.amount, kind: p.kind, months: p.months ?? null, start: p.start ?? null, dueDay: p.dueDay ?? null, voluntary: p.voluntary === true }));
    // A group with a monthly fee: its link works for the whole cycle and not after.
    const group = groupPlan(saved);
    const today = todayMx(Date.now());
    const cycleOver = !!group && !firstMonth(group, today);
    const vaquita = parseVaquita(project.vaquitaJson);
    // An open signup takes names until its time is up; nobody is charged until the list closes (see close-signup).
    const signup = signupState(vaquita, Date.now());
    const offer = vaquita ? {
      name: vaquita.name,
      each: vaquita.each,
      equation: fullEquation(vaquita),
      schedule: scheduleLabel(vaquita),
      mode: vaquita.mode,
      total: signup === 'open' ? vaquita.total ?? null : null,
      until: signup === 'open' ? vaquita.signupUntil ?? null : null,
      untilLabel: signup === 'open' && vaquita.signupUntil ? whenLabel(vaquita.signupUntil) : null,
    } : null;
    const listed = project.open && signup !== 'due' && signup !== 'closed' && !cycleOver;
    // Names only (never phones), and only when the organizer chose to show them; otherwise just how many. Oldest first.
    const showNames = project.showNames === true;
    const joined = vaquita && showNames
      ? [...taking].sort((a, b) => (a.regAt ?? '').localeCompare(b.regAt ?? '') || a.name.localeCompare(b.name, 'es')).map((p) => p.name).slice(0, 100)
      : [];
    if (method === 'GET') return json(200, { status: listed ? 'open' : 'closed', name: project.name ?? '', full, taken, plans, holdDays: project.capacity > 0 ? project.holdDays : null, vaquita: offer, joined, joinedCount: vaquita ? taking.length : 0 });
    if (!listed) return json(200, { status: 'closed' });

    if (!(await allow(client, `tok:${token.slice(0, 16)}:${hour}`, PER_TOKEN_PER_HOUR))) return json(200, { status: 'limit' });

    const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
    const tel = typeof body.tel === 'string' ? body.tel.replace(/\D/g, '') : '';
    const joining = body.accept === true;
    if (joining) {
      const gate = acceptJoin({ name, tel, accept: true });
      if (!gate.ok) return json(200, { status: 'invalid' });
    }
    // Each helper: name, how they are related, and a 10-digit WhatsApp. Duplicated numbers are dropped.
    const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
    const helperList = (Array.isArray(body.helpers) ? body.helpers : [])
      .map((h: { name?: unknown; rel?: unknown; tel?: unknown }) => ({ name: clean(h?.name, 40), rel: clean(h?.rel, 30), tel: typeof h?.tel === 'string' ? h.tel.replace(/\D/g, '') : '' }))
      .filter((h, i, all) => all.findIndex((x) => x.tel === h.tel) === i);
    const helpers = helperList.map((h) => h.tel);
    const sendTo = typeof body.sendTo === 'string' ? body.sendTo.replace(/\D/g, '') : '';
    // The other numbers are checked on both forms: a vaquita signup can register one too.
    const badNumbers = helperList.length > 3 || !helperList.every((h) => TEL10.test(h.tel)) || (sendTo !== '' && sendTo !== tel && !helpers.includes(sendTo));
    if (badNumbers || (!joining && (name.length < 2 || name.length > 60 || !TEL10.test(tel) || body.consent !== true))) {
      return json(200, { status: 'invalid' });
    }

    // Identifier: a picture from the bank (unique) or their own photo (only with consent, small JPEG).
    const photo = typeof body.photo === 'string' && body.photo.startsWith('data:image/jpeg;base64,') && /^[A-Za-z0-9+/=]+$/.test(body.photo.slice(23)) && body.photo.length <= 120_000 ? body.photo : '';
    let emblem = isEmblemId(body.emblem) ? body.emblem : '';
    // A vaquita signup that did not pick a character gets a free one, so nobody is left without an identifier.
    if (joining && !photo && !emblem) emblem = pickEmblems(taken, 1)[0]?.id ?? '';
    if (!joining && (photo ? body.photoConsent !== true : !emblem)) return json(200, { status: 'invalid' });

    const now = new Date().toISOString();
    /** One pending charge per payment of the vaquita. */
    async function makeCharges(personId: string, personName: string, personTel: string) {
      const accountId = project.accountId;
      const rows = !vaquita || !accountId ? [] : chargeRows(vaquita, todayMx(Date.now()));
      for (const r of rows) {
        must(await client.models.Charge.create({
          ...r,
          personId,
          personName,
          tel: personTel,
          accountId: accountId as string,
          status: 'PENDING',
          projectId: project.id,
          owner: project.owner,
        }), 'guardar cobro');
      }
      return rows;
    }

    /**
     * The group link the person pays from right after joining, when the organizer already made it. Only a person who has just joined gets it (never in the "already" answer).
     */
    async function groupShare(): Promise<{ token: string; base: string | null } | null> {
      const shares = await listAll<Schema['Share']['type']>((o) => client.models.Share.list({ ...o, filter: { projectId: { eq: project.id } } }));
      // The newest link with life left, never one about to die: it is the page they come back to when they pay later.
      const limit = new Date(Date.now() + GROUP_MARGIN_MS).toISOString();
      const live = shares
        .filter((x) => x.kind === 'GROUP' && !x.revokedAt && x.expiresAt > limit)
        .sort((a, b) => b.expiresAt.localeCompare(a.expiresAt))[0];
      // A short link has the app's own address; without it the page builds the long one (it knows the share function's address).
      return live ? { token: live.token, base: live.base && /^https:\/\/[a-z0-9.-]+(:\d{2,5})?$/i.test(live.base) ? live.base : null } : null;
    }
    const already = people.find((p) => p.tel === tel && p.status !== 'RELEASED');
    if (already) {
      // A signup that failed half way left the person without charges: finish it instead of locking them out.
      if (vaquita && signup === 'none' && project.accountId && takesPlaceByStatus(already.status)) {
        const mine = await listAll<Schema['Charge']['type']>((o) => client.models.Charge.list({ ...o, filter: { personId: { eq: already.id } } }));
        if (!mine.length) {
          await makeCharges(already.id, already.name, already.tel);
          return json(200, { status: 'registered' });
        }
      }
      return json(200, { status: 'already' });
    }
    if (!photo && emblem && taken.includes(emblem)) return json(200, { status: 'taken' });

    const startMonth = group ? firstMonth(group, today, body.startNow === true) : undefined;
    const created = await client.models.Person.create({
      ...(startMonth ? { startMonth } : {}),
      name,
      tel,
      helpers,
      helperNames: helperList.map((h) => h.name),
      helperRels: helperList.map((h) => h.rel),
      sendTo: sendTo || helpers[0] || tel, // with no helper, codes go to the person
      projectId: project.id,
      consentShared: true,
      ...(photo ? { photo, photoConsent: true } : { emblem }),
      via: 'QR',
      regAt: now,
      status: full ? 'WAITLIST' : 'ENROLLED',
      heldOn: now,
      owner: project.owner, // the row belongs to the collector, who is not the one calling
    });
    const me = must(created, 'guardar inscripción');

    // Two signups can pick the same picture at once: the earlier one keeps it, the later one is removed and asked again.
    if (!photo && emblem) {
      const same = (await everyPerson(client))
        .filter((p) => inProject(p) && p.status !== 'RELEASED' && p.emblem === emblem)
        .sort((a, b) => (a.regAt ?? '').localeCompare(b.regAt ?? '') || a.id.localeCompare(b.id));
      if (same[0] && same[0].id !== me.id) {
        must(await client.models.Person.delete({ id: me.id }), 'quitar imagen repetida');
        return json(200, { status: 'taken' });
      }
    }

    // Two signups can both see the last free place. Settle it by arrival order: those beyond capacity wait.
    let status = me.status;
    if (project.capacity > 0 && status === 'ENROLLED') {
      const after = (await everyPerson(client)).filter((p) => inProject(p) && takesPlaceByStatus(p.status));
      if (overflowIds(after.map((p) => ({ id: p.id, regAt: p.regAt })), project.capacity).includes(me.id)) {
        must(await client.models.Person.update({ id: me.id, status: 'WAITLIST' }), 'poner en espera');
        status = 'WAITLIST';
      }
    }
    let written: { concept: string; amount: number; month?: string | null; dueOn?: string | null }[] = [];
    if (vaquita && signup === 'none' && project.accountId && status === 'ENROLLED') {
      try {
        written = (await makeCharges(me.id, name, tel)) ?? [];
      } catch (e) {
        // Without charges the person could not pay: undo the signup so they can try again.
        await client.models.Person.delete({ id: me.id });
        throw e;
      }
    }
    if (group && status === 'ENROLLED') {
      // The scheduled job writes whatever fails here, so a problem does not undo the signup.
      const me2 = { id: me.id, name, tel, status, startMonth, joinedAt: now };
      // Nothing is owed yet (no enrolment, first month still ahead): their first month is written now, so they can pay it and secure the place.
      const owed = missingCharges(saved, [me2], [], today);
      const rows = owed.length ? owed : [advanceCharge(saved, me2, today)].filter((r): r is NonNullable<typeof r> => !!r);
      for (const r of rows) {
        const res = await client.models.Charge.create({ ...r, status: 'PENDING', projectId: project.id, owner: project.owner });
        if (res.errors?.length) console.warn('group charge not written', res.errors[0].message.slice(0, 120));
        else written.push(r);
      }
    }
    if (status === 'WAITLIST') return json(200, { status: 'waitlist' });
    // The first thing they can pay, with a link to do it now. Any failure here only means no link: the signup is already saved.
    let pay: { token: string; base: string | null; who: string; what: string; amount: number; voluntary: boolean } | undefined;
    // Why there is no link, for the page and the log: nothing to pay yet, the organizer has not made the group link, or a failure.
    let payWhy: 'sin-cobro' | 'sin-enlace' | 'error' | undefined;
    try {
      const first = firstPayment(saved, written);
      const share = first ? await groupShare() : null;
      if (first && share) pay = { ...share, who: me.id, ...first };
      else payWhy = first ? 'sin-enlace' : 'sin-cobro';
    } catch (e) {
      payWhy = 'error';
      console.warn('pay link not made', (e as Error).message.slice(0, 120));
    }
    if (!pay) console.warn('signup without pay link:', payWhy);
    return json(200, { status: 'registered', pay, payWhy });
  } catch (e) {
    // The message names the failing step and never contains names or phone numbers; the page shows it for now.
    const detail = (e as Error).message.slice(0, 200);
    console.error('register failed', detail);
    return json(200, { status: 'error', detail });
  }
};
