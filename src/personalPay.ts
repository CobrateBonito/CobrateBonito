// A friend pays from their own link. The decision of when to ask Pey for a CoDi QR
// lives here so tests can run it with a fake Pey and never touch the network.

import { monthName, parseAmount } from './model.ts';
import { characterSvg } from './characters.ts';

export const QR_TTL_MS = 24 * 60 * 60 * 1000;
export const QR_LOCK_MS = 20_000;
export const QR_EXPIRATION_SECONDS = 86400;
export const WHO_MISS_MAX = 20;
/** A friend can ask for the bank request this many times per hour, per charge. */
export const PUSH_PER_HOUR = 6;

export type QrCharge = {
  id: string;
  personId: string;
  status?: string | null;
  amount: number;
  concept: string;
  sentAt?: string | null;
  qrImage?: string | null;
  /** `${milliseconds}:${nonce}` while a QR is being asked for. */
  qrLock?: string | null;
  dueOn?: string | null;
  period?: number | null;
  month?: string | null;
};

export type PeyQrBody = {
  amount: number;
  concept: string;
  expiration: number;
  numRef: string;
  generateImage: true;
  bankAccountId: string;
  metadata: { chargeId: string };
};

const WHO_ID = /^[A-Za-z0-9-]{10,80}$/;

/** Reject junk immediately. A well-formed id that is not in this vaquita is foreign. */
export function whoVerdict(peopleIds: string[], who: string): 'ok' | 'invalid' | 'foreign' {
  if (!WHO_ID.test(who)) return 'invalid';
  return peopleIds.includes(who) ? 'ok' : 'foreign';
}

/** After this many unknown ids on one link in an hour, stop answering. */
export function missLimited(count: number, max = WHO_MISS_MAX): boolean {
  return count >= max;
}

/** The installment they should pay now: the earliest pending one. */
export function currentPeriodCharge(charges: QrCharge[]): QrCharge | null {
  const pending = charges.filter((c) => c.status !== 'PAID');
  if (!pending.length) return null;
  return [...pending].sort((a, b) => {
    const ak = a.dueOn || a.month || '';
    const bk = b.dueOn || b.month || '';
    if (ak !== bk) return ak < bk ? -1 : 1;
    return (a.period ?? 0) - (b.period ?? 0);
  })[0];
}

export function qrIsValid(charge: QrCharge, now: number): boolean {
  if (!charge.qrImage || !charge.sentAt || charge.status === 'PAID') return false;
  const sent = Date.parse(charge.sentAt);
  return Number.isFinite(sent) && now < sent + QR_TTL_MS;
}

function lockFresh(lock: string | null | undefined, now: number): boolean {
  if (!lock) return false;
  const ms = Number(lock.split(':')[0]);
  return Number.isFinite(ms) && now - ms < QR_LOCK_MS;
}

export function lockToken(now: number, nonce: string): string {
  return `${now}:${nonce}`;
}

/** Same body the signed-in "request QR" action sends to Pey. Concept is at most 40 characters. */
export function peyQrBody(charge: { id: string; amount: number; concept: string }, bankAccountId: string, numRef: string): PeyQrBody {
  return {
    amount: charge.amount,
    concept: charge.concept.slice(0, 40),
    expiration: QR_EXPIRATION_SECONDS,
    numRef,
    generateImage: true,
    bankAccountId,
    metadata: { chargeId: charge.id },
  };
}

export type PeyPushBody = {
  amount: number;
  phoneNumber: string;
  concept: string;
  numRef: string;
  bankAccountId: string;
  metadata: { chargeId: string };
};

/**
 * The CoDi request that goes to the friend's bank app. It always goes to the number they registered with,
 * never to one typed on the page, so nobody can use the link to ask a stranger for money.
 */
export function peyPushBody(charge: { id: string; amount: number; concept: string }, phone: string, bankAccountId: string, numRef: string): PeyPushBody {
  return {
    amount: charge.amount,
    phoneNumber: phone,
    concept: charge.concept.slice(0, 40),
    numRef,
    bankAccountId,
    metadata: { chargeId: charge.id },
  };
}

/** "••••34": enough for the friend to recognise the phone, not enough to reveal it. */
export const phoneHint = (tel: string) => `••••${tel.slice(-2)}`;

/**
 * The numbers a payer may send the bank request to. Someone who pays from another number registered it for
 * CoDi, so those come first; their own WhatsApp stays as a choice.
 */
export function pushPhones(own: string, helpers: (string | null | undefined)[] = []): string[] {
  return [...new Set([...helpers, own].filter((t): t is string => !!t && /^\d{10}$/.test(t)))];
}

/** The number picked in the form. The page only sends its position, never a number. */
export function chosenPhone(phones: string[], body: string | undefined, base64 = false): string | undefined {
  const text = base64 ? atob(body ?? '') : body ?? '';
  return phones[Number(new URLSearchParams(text).get('n') ?? 0)] ?? phones[0];
}

/** Voluntary cooperation: the least and the most one person can give in a single payment. */
export const VOLUNTARY_MIN = 1;
export const VOLUNTARY_MAX = 10_000;

/** The amount typed in the voluntary form, in whole cents, or null when it is not a usable amount. */
export function chosenAmount(body: string | undefined, base64 = false): number | null {
  const text = base64 ? atob(body ?? '') : body ?? '';
  const raw = new URLSearchParams(text).get('amount');
  if (raw == null) return null;
  const n = parseAmount(raw);
  const cents = Math.round(n * 100) / 100;
  return Number.isFinite(cents) && cents >= VOLUNTARY_MIN && cents <= VOLUNTARY_MAX ? cents : null;
}

export type PushNotice = 'sent' | 'limited' | 'failed';
export const isPushNotice = (v: unknown): v is PushNotice => v === 'sent' || v === 'limited' || v === 'failed';

export type PayPage =
  | { kind: 'paid' }
  | { kind: 'qr'; amount: number; image: string }
  /** Voluntary cooperation: the person has to say how much before a code can be made. */
  | { kind: 'amount'; suggested: number }
  | { kind: 'busy' }
  | { kind: 'unavailable' };

export async function ensurePersonalQr(opts: {
  charges: QrCharge[];
  now: number;
  nonce: string;
  numRef: string;
  bankAccountId: string;
  accountActive: boolean;
  getCharge: (id: string) => Promise<QrCharge | null>;
  compareAndLock: (id: string, token: string, now: number) => Promise<'ok' | 'lost'>;
  saveQr: (id: string, patch: { qrImage: string; transactionId: string; sentAt: string; sentAmount: number; qrLock: null }) => Promise<void>;
  clearLock: (id: string) => Promise<void>;
  /** The suggested amount when this charge is a voluntary contribution (the person chooses the amount), else null. */
  voluntary?: (charge: QrCharge) => number | null;
  pey: (body: PeyQrBody) => Promise<{ id?: string; qrImage?: string | null }>;
}): Promise<PayPage> {
  const allPaid = opts.charges.length > 0 && opts.charges.every((c) => c.status === 'PAID');
  if (allPaid) return { kind: 'paid' };
  const current = currentPeriodCharge(opts.charges);
  if (!current) return { kind: 'unavailable' };
  if (current.status === 'PAID') return { kind: 'paid' };
  if (qrIsValid(current, opts.now)) return { kind: 'qr', amount: current.amount, image: current.qrImage! };

  if (!opts.accountActive || !opts.bankAccountId) return { kind: 'unavailable' };
  const suggested = opts.voluntary?.(current) ?? null;
  if (suggested != null) return { kind: 'amount', suggested };
  const token = lockToken(opts.now, opts.nonce);
  if (lockFresh(current.qrLock, opts.now) && current.qrLock !== token) return { kind: 'busy' };

  const claimed = await opts.compareAndLock(current.id, token, opts.now);
  const again = await opts.getCharge(current.id);
  if (again && qrIsValid(again, opts.now)) return { kind: 'qr', amount: again.amount, image: again.qrImage! };
  if (claimed !== 'ok') return { kind: 'busy' };

  try {
    const body = peyQrBody(current, opts.bankAccountId, opts.numRef);
    const made = await opts.pey(body);
    if (!made.qrImage || !made.id) {
      await opts.clearLock(current.id);
      return { kind: 'unavailable' };
    }
    const sentAt = new Date(opts.now).toISOString();
    await opts.saveQr(current.id, {
      qrImage: made.qrImage,
      transactionId: made.id,
      sentAt,
      sentAmount: current.amount,
      qrLock: null,
    });
    return { kind: 'qr', amount: current.amount, image: made.qrImage };
  } catch {
    await opts.clearLock(current.id);
    return { kind: 'unavailable' };
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "2026-12-10" -> "10 de diciembre". Read as plain text so no time zone can move the day. */
export function dueLabel(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  const month = m ? MONTHS[Number(m[2]) - 1] : undefined;
  return m && month ? `${Number(m[3])} de ${month}` : '';
}

/** Pey sends the picture as bare base64; a stored data URL is kept as it is. */
/** True when the deadline (YYYY-MM-DD) is before today. */
export function isOverdue(iso: string | null | undefined, now: number): boolean {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(iso ?? '');
  return !!m && m[1] < new Date(now).toISOString().slice(0, 10);
}

export const qrSrc = (image: string) => (image.startsWith('data:') ? image : `data:image/png;base64,${image}`);

const PUSH_NOTICE: Record<PushNotice, string> = {
  sent: 'Listo. Abre la app de tu banco y aprueba la solicitud. Vence en 6 minutos.',
  limited: 'Ya pediste varias solicitudes. Espera un rato o usa el código de abajo.',
  failed: 'No pudimos mandar la solicitud. Usa el código de abajo.',
};

const SAME_PHONE_WITH_REQUEST =
  '<section class="help"><h2>¿Estás en el mismo celular con el que pagas?</h2>' +
  '<p>Un celular no puede escanear su propia pantalla. Usa la <strong>Opción 1</strong>: la solicitud llega a tu banco y la apruebas ahí. ' +
  'Si no te llega, abre este enlace en otra pantalla y escanea el código.</p></section>';

const SAME_PHONE =
  '<section class="help"><h2>¿Estás en el mismo celular con el que pagas?</h2>' +
  '<p>Un celular no puede escanear su propia pantalla. Tienes tres opciones:</p><ol>' +
  '<li><strong>Abre este enlace en otra pantalla</strong> y escanea el código con tu celular.</li>' +
  '<li><strong>Guarda el código en tus fotos</strong> y súbelo desde la app de tu banco, si tu banco lo permite.</li>' +
  '<li><strong>Pide la solicitud a tu banco:</strong> avisa a quien organiza para que te la mande.</li></ol></section>';

/** The payment notice the friend sees. It never receives an account number, so it cannot print one. */
export function personalPayHtml(opts: {
  name: string; title: string; page: PayPage; pesos: (n: number) => string; style: string; font: string;
  /** What is owed, when it is known even without a code. */
  amount?: number;
  /** YYYY-MM-DD, when the charge has a deadline. */
  dueOn?: string | null;
  /** The bank request is offered when this is set: the phone it will go to (hidden) and what happened last time. */
  /** `choices`: with more than one number, one button each, in the order of pushPhones. */
  push?: { phone: string; notice?: PushNotice; choices?: { phone: string; own: boolean }[] };
  /** What this person already paid, newest first: their proof of payment. */
  history?: { concept: string; month?: string | null; amount: number; paidAt?: string | null }[];
  /** Clock for the deadline check; the demo and the tests pass their own. */
  now?: number;
  /** An open signup that has not closed yet: the person is on the list but owes nothing until it does. */
  waiting?: { untilLabel: string; closed: boolean; total?: number; each?: number };
  /** The amount typed for a voluntary contribution was not usable. */
  amountError?: boolean;
}): string {
  const page = opts.page;
  const first = opts.name.trim().split(/\s+/)[0] ?? '';
  const history = opts.history ?? [];
  // Once paid, one loose amount would say less than the list below (and could be any of their charges).
  const amount = page.kind === 'qr' ? page.amount : (page.kind === 'paid' && history.length) || page.kind === 'amount' ? undefined : opts.amount;
  const paidOn = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', timeZone: 'America/Mexico_City' }) : '');
  const proof = history.length
    ? '<section class="card"><h2>Lo que ya pagaste</h2><dl class="facts">' +
      history.map((h) => `<div><dt>${esc(h.concept)}${h.month ? ` · ${esc(monthName(h.month).toLowerCase())}` : ''}${h.paidAt ? `<br><small>Pagado el ${paidOn(h.paidAt)}</small>` : ''}</dt><dd>${esc(opts.pesos(h.amount))}</dd></div>`).join('') +
      `<div><dt>Total</dt><dd>${esc(opts.pesos(history.reduce((n, h) => n + h.amount, 0)))}</dd></div></dl></section>`
    : '';
  const due = dueLabel(opts.dueOn);
  const facts = (state: string) =>
    '<dl class="facts">' +
    `<div><dt>A nombre de</dt><dd>${esc(opts.name)}</dd></div>` +
    (due && page.kind !== 'paid' ? `<div><dt>Fecha límite</dt><dd>${due}</dd></div>` : '') +
    `<div><dt>Estado</dt><dd>${state}</dd></div></dl>`;
  const money = amount ? `<p class="soft">Tu aportación</p><p class="eq">${esc(opts.pesos(amount))}</p>` : '';
  const card = (state: string) => `<section class="card"><p class="kicker">Vaquita</p><h2>${esc(opts.title)}</h2>${money}${facts(state)}</section>`;

  const overdue = isOverdue(opts.dueOn, opts.now ?? Date.now());
  const mood = overdue ? 'desaparecido' : opts.push?.notice === 'sent' ? 'puntual' : 'angustias';
  let body = '<p class="brand">Cóbrate bonito</p>';
  if (opts.waiting) {
    const w = opts.waiting;
    body +=
      `<section class="stage">${characterSvg('puntual')}<h1>¡Ya te apuntaste, ${esc(first)}!</h1><p>${w.closed ? 'La lista ya cerró. Estamos repartiendo la cuenta.' : 'Todavía se están apuntando.'}</p></section>` +
      `<section class="card"><p class="kicker">Vaquita</p><h2>${esc(opts.title)}</h2>` +
      (w.total ? `<p class="soft">Total a repartir</p><p class="eq">${esc(opts.pesos(w.total))}</p>` : '') +
      (w.each ? `<p class="soft">Cuota por persona</p><p class="eq">${esc(opts.pesos(w.each))}</p>` : '') +
      '<dl class="facts">' +
      `<div><dt>A nombre de</dt><dd>${esc(opts.name)}</dd></div>` +
      (w.closed ? '' : `<div><dt>La lista cierra</dt><dd>${esc(w.untilLabel)}</dd></div>`) +
      '<div><dt>Estado</dt><dd><span class="pill wait">Ya se apuntó</span></dd></div></dl></section>' +
      `<p class="joke">${w.each ? (w.closed ? 'Vuelve a abrir este enlace en unos minutos y verás cómo pagar tu cuota.' : 'Cuando cierre la lista, vuelve a abrir este enlace y verás cómo pagar tu cuota.') : w.closed ? 'Vuelve a abrir este enlace en unos minutos y verás cuánto te toca.' : 'Cuando cierre la lista, el total se divide entre quienes se apuntaron. Vuelve a abrir este enlace y verás cuánto te toca y cómo pagar.'}</p>`;
  } else if (page.kind === 'paid') {
    body +=
      `<section class="stage done">${characterSvg('millonario')}<h1>¡${esc(first)}, ya pagaste!</h1></section>` +
      card('<span class="pill paid">Pagado</span>') +
      proof +
      '<p class="joke">Tu cartera puede respirar tranquila.</p>';
  } else {
    body +=
      `<section class="stage">${characterSvg(mood)}<h1>${overdue ? `¡${esc(first)}, ¿dónde andas?` : `¡Hola, ${esc(first)}! 👀`}</h1><p>${overdue ? 'Tu fecha límite ya pasó. Aún estás a tiempo de ponerte al corriente.' : 'Tenemos un pequeño pendiente contigo.'}</p></section>` +
      card('<span class="pill wait">Pago pendiente</span>');
    if (page.kind === 'qr') {
      const note = opts.push?.notice ? PUSH_NOTICE[opts.push.notice] : '';
      const request = opts.push
        ? '<section class="card" id="pagar"><h2>Opción 1 · Pídele la solicitud a tu banco</h2>' +
          (note ? `<p class="${opts.push.notice === 'sent' ? 'ok' : 'warn'}" role="status">${note}</p>` : '') +
          ((opts.push.choices?.length ?? 0) > 1
            ? '<p>¿A qué celular la mandamos? Elige el que tiene CoDi. La apruebas en la app de tu banco, sin escanear nada.</p><form method="post">' +
              opts.push.choices!.map((c, i) => `<p><button class="cta" type="submit" name="n" value="${i}">PEDIR AL ${esc(c.phone)}${c.own ? ' (TU WHATSAPP)' : ''}</button></p>`).join('') +
              '</form>'
            : `<p>Te mandamos una solicitud de pago CoDi al celular ${esc(opts.push.phone)}. La apruebas en la app de tu banco, sin escanear nada.</p>` +
              '<form method="post"><button class="cta" type="submit">PEDIR LA SOLICITUD</button></form>') +
          '<p class="soft">Si no te llega, usa el código de abajo. No todos los bancos la reciben.</p></section>'
        : '';
      body +=
        '<a class="cta" href="#pagar">PAGAR AHORA</a>' +
        '<p class="joke">No es presión. Es matemáticas.</p>' +
        request +
        `<section class="card"${opts.push ? '' : ' id="pagar"'}><h2>${opts.push ? 'Opción 2 · Escanea el código' : 'Así pagas con CoDi'}</h2>` +
        `<img alt="Código para pagar ${esc(opts.pesos(page.amount))}" src="${esc(qrSrc(page.image))}">` +
        '<p>Abre la app de tu banco, elige <strong>CoDi</strong> y escanea el código. Revisa el monto antes de confirmar.</p>' +
        '<p class="soft">Esta página no muestra ninguna cuenta bancaria. El código dura 24 horas.</p></section>' +
        (opts.push ? SAME_PHONE_WITH_REQUEST : SAME_PHONE);
    } else if (page.kind === 'amount') {
      body +=
        '<section class="card" id="pagar"><h2>¿Cuánto quieres aportar?</h2>' +
        `<p>Este grupo es de cooperación voluntaria. Lo sugerido son <strong>${esc(opts.pesos(page.suggested))}</strong>, pero pones la cantidad que tú quieras.</p>` +
        (opts.amountError ? `<p class="warn" role="alert">Escribe una cantidad entre ${esc(opts.pesos(VOLUNTARY_MIN))} y ${esc(opts.pesos(VOLUNTARY_MAX))}.</p>` : '') +
        `<form method="post"><p><label for="amount">Tu aportación (pesos)</label><input id="amount" name="amount" type="text" inputmode="decimal" autocomplete="off" required value="${esc(String(page.suggested))}"></p>` +
        '<p><button class="cta" type="submit">CONTINUAR</button></p></form>' +
        '<p class="soft">Después te mostramos cómo pagar esa cantidad.</p></section>';
    } else if (page.kind === 'busy') {
      body += '<p class="warn">Se está preparando tu código. Vuelve a abrir el enlace en un momento.</p>';
    } else {
      body += '<p class="warn">El código todavía no está listo. Pídeselo a quien organiza.</p>';
    }
  }
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${opts.font}<title>${esc(opts.title)}</title><style>${opts.style}</style></head><body><main>${body}</main></body></html>`;
}
