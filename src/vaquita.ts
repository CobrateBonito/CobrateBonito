// A vaquita is a shared expense: one amount per person, once or in a tanda.
// Pure functions so the screens, the public signup and the tests share one truth.

export type Cadence = 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY';
export type VaquitaMode = 'ONCE' | 'TANDA';

export type Vaquita = {
  name: string;
  mode: VaquitaMode;
  /** Amount each person pays in each payment (the share, divided by the payments of a tanda). */
  each: number;
  heads: number;
  /** Set when the organizer typed a total and a head count. */
  total?: number;
  cadence?: Cadence;
  periods?: number;
  /** First due date, YYYY-MM-DD. */
  start?: string;
};

export type JoinInput = { name: string; tel: string; accept: boolean };

const DAY = 24 * 60 * 60 * 1000;
export const QR_TTL_MS = DAY;
export const PAY_SHARE_TTL_MS = 7 * DAY;

/** Pesos with a thousands comma and cents only when they are not zero. */
export function pesos(n: number): string {
  const cents = Math.round(n * 100);
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const frac = abs % 100;
  return frac ? `${sign}$${whole}.${String(frac).padStart(2, '0')}` : `${sign}$${whole}`;
}

/**
 * Split a total across N people. Cents are rounded; the last person carries the remainder
 * so the parts still add up to the total. The equation uses the even share.
 */
export function splitTotal(total: number, heads: number): { each: number; last: number; equation: string } {
  if (!(total > 0) || !Number.isInteger(heads) || heads < 1) {
    return { each: 0, last: 0, equation: '' };
  }
  const each = Math.round((total * 100) / heads) / 100;
  const last = Math.round((total - each * (heads - 1)) * 100) / 100;
  return { each, last, equation: `${pesos(total)} ÷ ${heads} = ${pesos(each)}` };
}

export function buildVaquita(input: {
  name: string;
  heads: number;
  mode: VaquitaMode;
  total?: number;
  each?: number;
  cadence?: Cadence;
  periods?: number;
  start?: string;
}): { ok: true; vaquita: Vaquita } | { ok: false; error: string } {
  const name = input.name.trim().replace(/\s+/g, ' ');
  if (name.length < 2) return { ok: false, error: 'Escribe el nombre de la vaquita.' };
  if (!Number.isInteger(input.heads) || input.heads < 1 || input.heads > 100) return { ok: false, error: 'Escribe cuántas personas son.' };
  let each = input.each ?? 0;
  let total = input.total;
  if (total != null && total > 0) {
    const split = splitTotal(total, input.heads);
    if (!(split.each > 0)) return { ok: false, error: 'El total no alcanza para repartirlo.' };
    each = split.each;
  }
  if (!(each > 0)) return { ok: false, error: 'Escribe cuánto paga cada persona.' };
  if (input.mode === 'TANDA') {
    if (input.cadence !== 'WEEKLY' && input.cadence !== 'BIWEEKLY' && input.cadence !== 'MONTHLY') return { ok: false, error: 'Elige cada cuánto se paga.' };
    if (!Number.isInteger(input.periods) || (input.periods ?? 0) < 2 || (input.periods ?? 0) > 52) return { ok: false, error: 'Una tanda tiene al menos dos pagos.' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.start ?? '')) return { ok: false, error: 'Elige el primer día de pago.' };
    // The total is split between people first, then each person's share between the payments.
    if (total != null && total > 0) each = Math.round((each * 100) / (input.periods as number)) / 100;
    if (!(each > 0)) return { ok: false, error: 'El total no alcanza para repartirlo en esos pagos.' };
  }
  return {
    ok: true,
    vaquita: {
      name,
      mode: input.mode,
      each,
      heads: input.heads,
      total,
      cadence: input.mode === 'TANDA' ? input.cadence : undefined,
      periods: input.mode === 'TANDA' ? input.periods : 1,
      start: input.mode === 'TANDA' ? input.start : undefined,
    },
  };
}

/** What one person pays in each payment. The last one carries the leftover cents, so the payments add up to their share. */
export function installments(v: Vaquita): number[] {
  const n = v.mode === 'ONCE' ? 1 : (v.periods ?? 1);
  const out = Array<number>(n).fill(v.each);
  if (v.total && n > 1) {
    const share = splitTotal(v.total, v.heads).each;
    out[n - 1] = Math.round((share - v.each * (n - 1)) * 100) / 100;
  }
  return out;
}

/** The whole calculation in words: "$2,500 ÷ 5 = $500 por persona · $500 ÷ 4 = $125". Empty when no total was typed. */
export function fullEquation(v: Vaquita): string {
  if (!v.total) return '';
  const split = splitTotal(v.total, v.heads);
  const n = v.mode === 'ONCE' ? 1 : (v.periods ?? 1);
  return n > 1 ? `${split.equation} por persona · ${pesos(split.each)} ÷ ${n} = ${pesos(v.each)}` : split.equation;
}

export function parseVaquita(json: string | null | undefined): Vaquita | null {
  if (!json) return null;
  try {
    const raw = JSON.parse(json) as Partial<Vaquita>;
    const built = buildVaquita({
      name: String(raw.name ?? ''),
      heads: Number(raw.heads),
      mode: raw.mode === 'TANDA' ? 'TANDA' : 'ONCE',
      total: typeof raw.total === 'number' ? raw.total : undefined,
      each: typeof raw.each === 'number' ? raw.each : undefined,
      cadence: raw.cadence,
      periods: raw.periods,
      start: raw.start,
    });
    return built.ok ? built.vaquita : null;
  } catch {
    return null;
  }
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Due dates of a tanda, or a single date when it is paid once. */
export function schedule(v: Vaquita, today = '2026-01-01'): string[] {
  const periods = v.mode === 'ONCE' ? 1 : (v.periods ?? 1);
  const start = v.start && /^\d{4}-\d{2}-\d{2}$/.test(v.start) ? v.start : today;
  const [y, m, d] = start.split('-').map(Number);
  const out: string[] = [];
  for (let i = 0; i < periods; i++) {
    const dt = new Date(y, m - 1, d);
    if (v.mode === 'TANDA' && v.cadence === 'MONTHLY') dt.setMonth(dt.getMonth() + i);
    else if (v.mode === 'TANDA' && v.cadence === 'BIWEEKLY') dt.setDate(dt.getDate() + i * 14);
    else if (v.mode === 'TANDA' && v.cadence === 'WEEKLY') dt.setDate(dt.getDate() + i * 7);
    out.push(iso(dt));
  }
  return out;
}

export function scheduleLabel(v: Vaquita): string {
  if (v.mode === 'ONCE') return `Un solo pago de ${pesos(v.each)}`;
  const when = v.cadence === 'WEEKLY' ? 'cada semana' : v.cadence === 'BIWEEKLY' ? 'cada dos semanas' : 'cada mes';
  return `${v.periods} pagos de ${pesos(v.each)}, ${when}`;
}

export function acceptJoin(input: JoinInput): { ok: true } | { ok: false; error: string } {
  const name = input.name.trim().replace(/\s+/g, ' ');
  const tel = input.tel.replace(/\D/g, '');
  if (name.length < 2 || name.length > 60) return { ok: false, error: 'Escribe tu nombre.' };
  if (!/^[0-9]{10}$/.test(tel)) return { ok: false, error: 'Tu WhatsApp debe tener 10 números.' };
  if (!input.accept) return { ok: false, error: 'Marca la casilla para aceptar el monto y cómo se paga.' };
  return { ok: true };
}

export type Progress = { paid: number; total: number; done: number; heads: number; money: string; count: string; ratio: number };

/** Progress from the charges that exist. A person counts as done when every one of their charges is paid. */
export function progress(peopleIds: string[], charges: { personId: string; amount: number; status?: string | null }[]): Progress {
  const mine = charges.filter((c) => peopleIds.includes(c.personId));
  const paid = mine.filter((c) => c.status === 'PAID').reduce((n, c) => n + c.amount, 0);
  const total = mine.reduce((n, c) => n + c.amount, 0);
  const done = peopleIds.filter((id) => {
    const rows = mine.filter((c) => c.personId === id);
    return rows.length > 0 && rows.every((c) => c.status === 'PAID');
  }).length;
  return {
    paid,
    total,
    done,
    heads: peopleIds.length,
    money: `${pesos(paid)} de ${pesos(total)}`,
    count: `${done} / ${peopleIds.length}`,
    ratio: total > 0 ? Math.min(1, paid / total) : 0,
  };
}

export function remindOne(vaquitaName: string, amount: number, link: string): string {
  return `Te falta pagar ${pesos(amount)} de ${vaquitaName}. ${link}`.trim();
}

export function remindAll(vaquitaName: string, owing: { name: string; amount: number }[], link: string): string {
  const lines = owing.map((o) => `${o.name}: ${pesos(o.amount)}`);
  return `Falta pagar en ${vaquitaName}:\n${lines.join('\n')}\n${link}`.trim();
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

import { characterSvg } from './characters.ts';

export type GroupRow = { name: string; amount: number; paid: boolean; payUrl: string };

/** Public group page. Lists who paid. Never includes a CLABE or account number. */
export function groupPageHtml(opts: { title: string; rows: GroupRow[]; style: string; font: string }): string {
  const everyonePaid = opts.rows.length > 0 && opts.rows.every((r) => r.paid);
  const rows = opts.rows.map((r) => (
    `<li class="row"><span>${esc(r.name)}</span>` +
    (r.paid
      ? `<span class="pill paid">Pagado</span>`
      : `<a class="pill wait" href="${esc(r.payUrl)}">Pendiente</a>`) +
    `</li>`
  )).join('');
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${opts.font}<title>${esc(opts.title)}</title><style>${opts.style}</style></head><body><main><section class="stage${everyonePaid ? ' done' : ''}">${characterSvg(everyonePaid ? 'millonario' : 'cobrador')}</section><p class="kicker">La vaquita</p><h1>${esc(opts.title)}</h1><ul class="rows">${rows}</ul><p class="soft">Cada quien paga desde su propio enlace. Aquí no aparece ninguna cuenta bancaria.</p></main></body></html>`;
}

export type PayLink = 'ok' | 'share-dead' | 'qr-dead';

/**
 * A pay link lives 7 days, but the CoDi QR inside it only lasts 24 hours from when it was created.
 * After that the page must ask for a new QR instead of showing a dead code.
 */
export function payLinkState(now: number, shareExpiresAt: number, qrSentAt: number | null): PayLink {
  if (now >= shareExpiresAt) return 'share-dead';
  if (qrSentAt != null && now >= qrSentAt + QR_TTL_MS) return 'qr-dead';
  return 'ok';
}

export const QR_EXPIRED_COPY = 'Este código ya venció. Pide un QR nuevo a quien organiza la vaquita.';
