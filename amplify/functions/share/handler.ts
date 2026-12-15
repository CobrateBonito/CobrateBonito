import type { LambdaFunctionURLHandler } from 'aws-lambda';
import { createHash } from 'node:crypto';
import { Amplify } from 'aws-amplify';
import { generateClient } from 'aws-amplify/data';
import { getAmplifyDataClientConfig } from '@aws-amplify/backend/function/runtime';
import { env } from '$amplify/env/share';
import type { Schema } from '../../data/resource';
import { SHARE_MARK, isProbe, parseShareRequest } from '../../../src/links';
import { characterSvg } from '../../../src/characters';
import { listAll } from '../../../src/listAll';
import { groupPlan, voluntaryPlan } from '../../../src/group';
import { parsePlans } from '../../../src/plans';
import { QR_EXPIRED_COPY, fullEquation, groupPageHtml, parseVaquita, scheduleLabel, payLinkState, pesos, signupState, whenLabel } from '../../../src/vaquita';
import { isAllowed, isPeyId } from '../pey/allowed';
import {
  PUSH_PER_HOUR, chosenAmount, chosenPhone, currentPeriodCharge, pushPhones, ensurePersonalQr, isPushNotice, missLimited, personalPayHtml, peyPushBody, phoneHint,
  qrIsValid, whoVerdict,
  type PeyQrBody, type PushNotice, type QrCharge,
} from '../../../src/personalPay';
import { FONT, STYLE } from '../../../src/publicStyle';

type Client = ReturnType<typeof generateClient<Schema>>;

function asQrCharge(c: Schema['Charge']['type']): QrCharge {
  return {
    id: c.id, personId: c.personId, status: c.status, amount: c.amount, concept: c.concept,
    sentAt: c.sentAt, qrImage: c.qrImage, qrLock: c.qrLock, dueOn: c.dueOn, period: c.period, month: c.month,
  };
}

async function peyPost<T>(path: string, body: unknown): Promise<T> {
  const key = String((env as { PEY_API_KEY?: string }).PEY_API_KEY ?? '').trim().replace(/^Bearer\s+/i, '');
  if (!key) throw new Error('sin llave');
  const res = await fetch(`https://api.pey.mx${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error('pey');
  return (text ? JSON.parse(text) : {}) as T;
}

const askPey = (body: PeyQrBody) => peyPost<{ id?: string; qrImage?: string | null }>('/codi/qr', body);

/** The account that receives the money, only when Pey has it active and it is one this app may use. */
async function activeAccount(client: Client, accountId: string): Promise<{ peyId: string } | null> {
  const { data: account } = await client.models.Account.get({ id: accountId });
  const list = (env as { ALLOWED_CLABES?: string }).ALLOWED_CLABES;
  const active = !!account && account.codiStatus === 'ACTIVE' && isPeyId(account.peyId) && isAllowed(account.clabe, list);
  return active && account?.peyId ? { peyId: account.peyId } : null;
}

/** Public page views per link per hour, and per IP per hour across links. Pending confirmation by the team (see docs/RATE-LIMITS.md). */
const PAGE_PER_LINK_PER_HOUR = 200;
const PAGE_PER_IP_PER_HOUR = 600;

/** End of the current hour window (UTC), as ISO: a counter stops counting then. */
const windowEndIso = () => new Date(Math.floor(Date.now() / 3600000) * 3600000 + 3600000).toISOString();

/** Counts one use in a stored counter. Returns false once the limit is reached. */
async function underLimit(client: Client, key: string, max: number): Promise<boolean> {
  const prev = await client.models.RegAttempt.get({ key });
  const expired = !!prev.data?.expiresAt && Date.parse(prev.data.expiresAt) <= Date.now();
  const count = !prev.data || expired ? 0 : prev.data.count;
  if (count >= max) return false;
  const expiresAt = windowEndIso();
  if (prev.data) await client.models.RegAttempt.update({ key, count: count + 1, expiresAt });
  else await client.models.RegAttempt.create({ key, count: 1, expiresAt });
  return true;
}

/** Asks Pey to send the CoDi request to one of the numbers the person registered. */
async function sendPush(client: Client, charge: QrCharge, phone: string, accountId: string): Promise<PushNotice> {
  const account = await activeAccount(client, accountId);
  if (!account) return 'failed';
  if (!(await underLimit(client, `push:${charge.id}:${new Date().toISOString().slice(0, 13)}`, PUSH_PER_HOUR))) return 'limited';
  try {
    const made = await peyPost<{ transactionId?: string }>('/codi/pn', peyPushBody(charge, phone, account.peyId, String(Date.now()).slice(-7)));
    // The request's own id is kept, as the app does: without it, «Revisar si ya pagó» cannot find this payment
    // when Pey's notice does not arrive. The QR keeps its picture and its clock.
    await client.models.Charge.update({ id: charge.id, via: 'CODI', pushTel: phone, ...(made.transactionId ? { transactionId: made.transactionId } : {}) });
    return 'sent';
  } catch {
    return 'failed';
  }
}

async function openPersonalQr(client: Client, charges: QrCharge[], accountId: string, voluntary?: (c: QrCharge) => number | null) {
  const account = await activeAccount(client, accountId);
  const active = !!account;
  return ensurePersonalQr({
    charges,
    now: Date.now(),
    nonce: Math.random().toString(36).slice(2),
    numRef: String(Date.now()).slice(-7),
    bankAccountId: account?.peyId ?? '',
    accountActive: active,
    getCharge: async (id) => {
      const got = await client.models.Charge.get({ id });
      return got.data ? asQrCharge(got.data) : null;
    },
    compareAndLock: async (id, token, now) => {
      const got = await client.models.Charge.get({ id });
      const row = got.data ? asQrCharge(got.data) : null;
      if (!row || qrIsValid(row, now)) return 'lost';
      const held = !!row.qrLock && row.qrLock !== token && now - Number(row.qrLock.split(':')[0]) < 20_000;
      if (held) return 'lost';
      await client.models.Charge.update({ id, qrLock: token });
      const again = await client.models.Charge.get({ id });
      return again.data?.qrLock === token ? 'ok' : 'lost';
    },
    saveQr: async (id, patch) => { await client.models.Charge.update({ id, ...patch }); },
    clearLock: async (id) => { await client.models.Charge.update({ id, qrLock: null }); },
    voluntary,
    pey: askPey,
  });
}

// Public page for a payment code or a receipt that was sent by WhatsApp as a link.
// The link carries a long random token; the page shows the picture and, in WhatsApp, a preview of it.
// It never reveals the account that receives the money: only what is already printed in the picture.
// It is reached on the app's own domain (/p/<token>, proxied by an Amplify rewrite) or on the function's own address.

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const html = (statusCode: number, body: string) => ({
  statusCode,
  headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
  body,
});

/** Back to the page with a relative address, so it works under the app's own domain and on the function's address. */
const redirect = (to: string) => ({ statusCode: 303, headers: { location: to, 'cache-control': 'no-store' }, body: '' });

const MARK = `<meta name="${SHARE_MARK}" content="1">`;

const gone = () =>
  html(
    404,
    `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">${MARK}${FONT}<title>Enlace vencido</title><style>${STYLE}</style></head><body><main><section class="stage">${characterSvg('desaparecido')}</section><h1>Este enlace ya no sirve</h1><p class="soft">Pídele a quien te lo mandó que te lo envíe otra vez.</p><p><a class="pill wait" href="/">Ir al inicio</a></p></main></body></html>`,
  );

/** The code to pay is a picture scanned from another screen; this says what to do when the link was opened on the same phone. */
const SAME_PHONE_HELP =
  '<section class="help"><h2>¿Lo abriste en el mismo celular con el que vas a pagar?</h2>' +
  '<p>Un celular no puede escanear su propia pantalla. Tienes tres opciones:</p><ol>' +
  '<li><strong>Ábrelo en otra pantalla.</strong> Abre esta liga en otro celular, una tableta o una computadora, y escanea el código con tu celular.</li>' +
  '<li><strong>Guárdalo en tus fotos.</strong> Mantén el dedo sobre el código y elige guardar la imagen. Luego, en la app de tu banco, elige CoDi y busca usar una imagen de tu galería, si tu banco lo permite.</li>' +
  '<li><strong>Pide que te lo manden a tu banco.</strong> Avisa a quien te cobra para que te mande la solicitud de pago directo a tu celular.</li></ol></section>';

// Only the app's own address may be used as the public base of the picture (written by the signed-in collector).
const BASE = /^https:\/\/[a-z0-9.-]+(:\d{2,5})?$/i;

export const handler: LambdaFunctionURLHandler = async (event) => {
  const method = event.requestContext.http.method;
  if (method !== 'GET' && method !== 'HEAD' && method !== 'POST') return gone();

  // The app asks this to know the short link is wired up (answers 200 so no proxy rewrites the answer).
  if (isProbe(event.rawPath)) {
    return html(200, `<!doctype html><html lang="es"><head>${MARK}</head><body>ok</body></html>`);
  }

  const asked = parseShareRequest(event.rawPath, event.queryStringParameters ?? {});
  if (!asked) return gone();
  const { token } = asked;

  try {
    const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(env);
    Amplify.configure(resourceConfig, libraryOptions);
    const client = generateClient<Schema>({ authMode: 'iam' });

    // The page is public, so the limit is per link and per IP, never per person (there is no signed-in user here).
    // A probe never counts. Over the limit the page answers exactly like a dead link: nothing about why.
    const hour = new Date().toISOString().slice(0, 13);
    const ipKey = createHash('sha256').update(event.requestContext.http.sourceIp ?? 'unknown').digest('hex').slice(0, 16);
    if (!(await underLimit(client, `page:${token.slice(0, 16)}:${hour}`, PAGE_PER_LINK_PER_HOUR))) return gone();
    if (!(await underLimit(client, `pageip:${ipKey}:${hour}`, PAGE_PER_IP_PER_HOUR))) return gone();

    const found = await client.models.Share.listShareByToken({ token });
    const row = found.data?.[0];
    if (!row || row.revokedAt || (row.expiresAt && row.expiresAt < new Date().toISOString())) return gone();

    const qrDead = row.kind === 'PAY' && row.qrExpiresAt
      ? payLinkState(Date.now(), Date.parse(row.expiresAt), Date.parse(row.qrExpiresAt) - 24 * 60 * 60 * 1000) === 'qr-dead'
      : false;

    if (method === 'POST' && !(row.kind === 'GROUP' && row.projectId && event.queryStringParameters?.who)) return gone();
    if (row.kind === 'GROUP' && row.projectId && !asked.image) {
      const people = (await listAll<Schema['Person']['type']>((o) => client.models.Person.list(o)))
        .filter((p) => p.projectId === row.projectId && p.status !== 'RELEASED');
      const charges = (await listAll<Schema['Charge']['type']>((o) => client.models.Charge.list(o)))
        .filter((c) => c.projectId === row.projectId);
      const who = event.queryStringParameters?.who ?? '';
      // An open signup has no charges until it closes: the pages say so instead of "unavailable".
      const proj = await client.models.Project.get({ id: row.projectId });
      const vq = parseVaquita(proj.data?.vaquitaJson);
      // In a group with a monthly fee, someone with nothing charged yet owes nothing.
      const plans = parsePlans(proj.data?.plansJson);
      const group = !!groupPlan(plans);
      // Voluntary cooperation: the fee is only a suggestion, so the person says how much before a code exists.
      const suggestedFor = (c: QrCharge) => voluntaryPlan(plans, c.concept)?.amount ?? null;
      const signup = signupState(vq, Date.now());
      const collecting = signup === 'open' || signup === 'due';
      const untilLabel = vq?.signupUntil ? whenLabel(vq.signupUntil) : '';
      const origin = row.base && BASE.test(row.base) ? row.base : `https://${event.requestContext.domainName}`;
      const linkFor = (id: string) => `${origin}/p/${token}?who=${encodeURIComponent(id)}`;
      if (who) {
        const verdict = whoVerdict(people.map((p) => p.id), who);
        if (verdict !== 'ok') {
          if (verdict === 'foreign') {
            const key = `who:${token.slice(0, 16)}:${hour}`;
            const prev = await client.models.RegAttempt.get({ key });
            const expired = !!prev.data?.expiresAt && Date.parse(prev.data.expiresAt) <= Date.now();
            const count = !prev.data || expired ? 0 : prev.data.count;
            if (missLimited(count)) return gone();
            const expiresAt = windowEndIso();
            if (prev.data) await client.models.RegAttempt.update({ key, count: count + 1, expiresAt });
            else await client.models.RegAttempt.create({ key, count: 1, expiresAt });
          }
          return gone();
        }
        const person = people.find((p) => p.id === who)!;
        const mineRaw = charges.filter((c) => c.personId === person.id);
        const pending = mineRaw.find((c) => c.status !== 'PAID');
        const now = pending ? currentPeriodCharge(mineRaw.map(asQrCharge)) : null;
        // The request button is a POST (a link preview must never send money requests). After it, go back to the page.
        const phones = pushPhones(person.tel, person.helpers ?? []);
        if (method === 'POST') {
          // The amount form of a voluntary contribution. It only works while no valid code exists for that charge.
          if (new URLSearchParams(event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString('utf8') : event.body ?? '').has('amount')) {
            const amount = chosenAmount(event.body, event.isBase64Encoded);
            if (!now || !pending || suggestedFor(now) == null || qrIsValid(now, Date.now())) return redirect(`?who=${encodeURIComponent(who)}`);
            if (amount == null) return redirect(`?who=${encodeURIComponent(who)}&amount=bad`);
            const fresh = { ...now, amount, qrImage: null, sentAt: null, qrLock: null };
            await client.models.Charge.update({ id: now.id, amount, qrImage: null, sentAt: null, sentAmount: null, qrLock: null });
            await openPersonalQr(client, mineRaw.map((c) => (c.id === now.id ? fresh : asQrCharge(c))), pending.accountId);
            return redirect(`?who=${encodeURIComponent(who)}`);
          }
          let notice: PushNotice = 'failed';
          const to = chosenPhone(phones, event.body, event.isBase64Encoded);
          if (now && pending && to) notice = await sendPush(client, now, to, pending.accountId);
          return redirect(`?who=${encodeURIComponent(who)}&notice=${notice}`);
        }
        const waiting = collecting && !mineRaw.length ? { untilLabel, closed: signup === 'due', total: vq?.total, each: vq && !vq.total ? vq.each : undefined } : undefined;
        const page = !mineRaw.length
          ? { kind: 'unavailable' as const }
          : pending
            ? await openPersonalQr(client, mineRaw.map(asQrCharge), pending.accountId, suggestedFor)
            : { kind: 'paid' as const };
        const noticeAsked = event.queryStringParameters?.notice;
        const canAsk = page.kind === 'qr' && !!pending && !!(await activeAccount(client, pending.accountId));
        return html(200, personalPayHtml({
          name: person.name, title: row.title, page, pesos,
          history: mineRaw.filter((c) => c.status === 'PAID').sort((a, b) => (b.paidAt ?? '').localeCompare(a.paidAt ?? '')).slice(0, 12).map((c) => ({ concept: c.concept, month: c.month, amount: c.amount, paidAt: c.paidAt })), style: STYLE, font: FONT, amount: now?.amount ?? mineRaw[0]?.amount, dueOn: now?.dueOn, waiting, amountError: event.queryStringParameters?.amount === 'bad',
          push: canAsk && phones.length ? { phone: phoneHint(phones[0]), choices: phones.map((t) => ({ phone: phoneHint(t), own: t === person.tel })), notice: isPushNotice(noticeAsked) ? noticeAsked : undefined } : undefined,
        }));
      }
      return html(200, groupPageHtml({
        title: row.title,
        ...(group ? { kicker: 'El grupo', paidLabel: 'Al corriente' } : {}),
        style: STYLE,
        font: FONT,
        summary: vq ? (vq.heads > 0 ? `${scheduleLabel(vq)}${fullEquation(vq) ? `. ${fullEquation(vq)}` : ''}` : vq.total ? `Total a repartir: ${pesos(vq.total)}. Se divide entre quienes se apunten.` : collecting ? `${scheduleLabel(vq)}. El total depende de cuántos se apunten.` : undefined) : undefined,
        // Anyone who opens the group link can sign up while the list is open (only when the app's own address is known).
        joinUrl: signup === 'open' && row.base && BASE.test(row.base) && proj.data?.token ? `${row.base}/?i=${encodeURIComponent(proj.data.token)}` : undefined,
        note: signup === 'open' ? `Inscripción abierta hasta el ${untilLabel}. Toca tu nombre cuando cierre.` : signup === 'due' ? 'La lista ya cerró. Estamos repartiendo la cuenta.' : undefined,
        rows: people.map((p) => {
          const mine = charges.filter((c) => c.personId === p.id);
          return { name: p.name, amount: mine[0]?.amount ?? 0, paid: (group || mine.length > 0) && mine.every((c) => c.status === 'PAID'), payUrl: linkFor(p.id), waiting: collecting && !mine.length };
        }),
      }));
    }

    if (asked.image) {
      return {
        statusCode: 200,
        headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=3600', 'x-robots-tag': 'noindex' },
        isBase64Encoded: true,
        body: row.image.replace(/^data:image\/png;base64,/, ''),
      };
    }

    // On the app's domain the picture is /p/<token>.png; on the function's own address it is /<token>.png.
    const image = row.base && BASE.test(row.base)
      ? `${row.base}/p/${token}.png`
      : `https://${event.requestContext.domainName}/${token}.png`;
    return html(
      200,
      `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">` +
        `<title>${esc(row.title)}</title>` +
        `<meta property="og:type" content="website"><meta property="og:title" content="${esc(row.title)}"><meta property="og:description" content="${esc(row.description)}">` +
        `<meta property="og:image" content="${esc(image)}"><meta property="og:image:width" content="720"><meta property="og:image:height" content="900">` +
        `<meta name="twitter:card" content="summary_large_image">${FONT}<style>${STYLE}</style></head>` +
        `<body><main><h1>${esc(row.title)}</h1>${qrDead ? `<p class="warn">${QR_EXPIRED_COPY}</p>` : ''}<img src="${esc(image)}" alt="${esc(row.title)}"><p>${esc(row.description)}</p>${row.kind === 'PAY' && !qrDead ? SAME_PHONE_HELP : ''}</main></body></html>`,
    );
  } catch (e) {
    console.error('share failed', (e as Error).message.slice(0, 200));
    return gone();
  }
};
