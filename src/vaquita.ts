// A vaquita is a shared expense: one amount per person, once or in a tanda.
// Pure functions so the screens, the public signup and the tests share one truth.

import { MAX_AMOUNT, parseAmount } from './model.ts';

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
  /**
   * Open signup: the time (ISO) when the list closes. Until then nobody is charged and the number of people
   * is unknown (`heads` is 0). At that time either the total is split between whoever signed up (`total` set),
   * or each of them is charged the fixed fee (`each` set, no total).
   */
  signupUntil?: string;
  /** ISO time the signup list was closed and the split was made. */
  closedAt?: string;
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

function tandaError(input: { cadence?: Cadence; periods?: number; start?: string }, today: string, allowPastStart = false): string {
  if (input.cadence !== 'WEEKLY' && input.cadence !== 'BIWEEKLY' && input.cadence !== 'MONTHLY') return 'Elige cada cuánto se paga.';
  if (!Number.isInteger(input.periods) || (input.periods ?? 0) < 2 || (input.periods ?? 0) > 52) return 'Una tanda tiene al menos dos pagos.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.start ?? '')) return 'Elige el primer día de pago.';
  if (!allowPastStart && (input.start as string) < today) return 'El primer día de pago ya pasó. Elige una fecha de hoy en adelante.';
  return '';
}

/** Most people an open signup can hold: the same ceiling as a vaquita with a fixed head count. */
export const MAX_HEADS = 100;

/** Fewest people the creation form accepts (2–100). `buildVaquita` itself allows 1, so a signup that closes with one person still works. */
export const MIN_HEADS = 2;

/**
 * A vaquita whose people are not known yet: there is a time limit and either a total, which whoever signs up
 * before the limit shares, or a fee per person. Nobody is charged until `finishSignup` closes the list.
 */
export function buildOpenVaquita(input: {
  name: string;
  total?: number;
  /** Fee per person (per payment in a tanda). Given instead of a total. */
  each?: number;
  until: string;
  mode: VaquitaMode;
  cadence?: Cadence;
  periods?: number;
  start?: string;
}, today: string = todayMx(Date.now()), opts: {
  /** Set when the vaquita already exists and is only being rebuilt (read back, closed, one more person):
   * its first payment day has legitimately passed by then, so the past-date check does not apply.
   * Creation always leaves it unset. */
  allowPastStart?: boolean;
} = {}): { ok: true; vaquita: Vaquita } | { ok: false; error: string } {
  const name = input.name.trim().replace(/\s+/g, ' ');
  if (name.length < 2) return { ok: false, error: 'Escribe el nombre de la vaquita.' };
  const fee = input.each !== undefined;
  if (fee) {
    if (!((input.each as number) > 0)) return { ok: false, error: 'Escribe cuánto paga cada persona.' };
    if ((input.each as number) > MAX_AMOUNT) return { ok: false, error: `Lo que paga cada persona no puede pasar de ${pesos(MAX_AMOUNT)}.` };
  } else {
    if (!((input.total ?? 0) > 0)) return { ok: false, error: 'Escribe el total a repartir.' };
    if ((input.total as number) > MAX_AMOUNT) return { ok: false, error: `El total no puede pasar de ${pesos(MAX_AMOUNT)}.` };
  }
  if (!Number.isFinite(Date.parse(input.until))) return { ok: false, error: 'Elige cuánto tiempo hay para apuntarse.' };
  if (input.mode === 'TANDA') {
    const bad = tandaError(input, today, opts.allowPastStart);
    if (bad) return { ok: false, error: bad };
  }
  return {
    ok: true,
    vaquita: {
      name,
      mode: input.mode,
      each: fee ? (input.each as number) : 0,
      heads: 0,
      total: fee ? undefined : input.total,
      cadence: input.mode === 'TANDA' ? input.cadence : undefined,
      periods: input.mode === 'TANDA' ? input.periods : 1,
      start: input.mode === 'TANDA' ? input.start : undefined,
      signupUntil: input.until,
    },
  };
}

export type SignupState = 'none' | 'open' | 'due' | 'closed';

/** none: a vaquita with fixed people. open: still taking names. due: the time is up but the split was not made yet. closed: done. */
export function signupState(v: Vaquita | null | undefined, now: number): SignupState {
  if (!v?.signupUntil) return 'none';
  if (v.closedAt) return 'closed';
  return now < Date.parse(v.signupUntil) ? 'open' : 'due';
}

/** The vaquita once the list is closed: the total split between whoever signed up, or the fee for each one. */
export function finishSignup(v: Vaquita, joined: number, now: number): Vaquita | null {
  const closedAt = new Date(now).toISOString();
  if (joined < 1) return { ...v, heads: 0, each: v.total ? 0 : v.each, closedAt };
  const built = buildVaquita({ name: v.name, heads: joined, mode: v.mode, total: v.total, each: v.total ? undefined : v.each, cadence: v.cadence, periods: v.periods, start: v.start }, todayMx(now), { allowPastStart: true });
  return built.ok ? { ...built.vaquita, signupUntil: v.signupUntil, closedAt } : null;
}

const MX = 'America/Mexico_City';

/** Today in Mexico City, YYYY-MM-DD: the server runs in UTC, and a due date must not be tomorrow's. */
export function todayMx(now: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: MX, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** "8 de diciembre, 18:00", in Mexico City time. */
export function whenLabel(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const day = new Intl.DateTimeFormat('es-MX', { timeZone: MX, day: 'numeric', month: 'long' }).format(t);
  const hour = new Intl.DateTimeFormat('es-MX', { timeZone: MX, hour: '2-digit', minute: '2-digit', hour12: false }).format(t);
  return `${day}, ${hour}`;
}

/** Time left: "35 min", "2 h 10 min", "3 días". */
export function timeLeft(iso: string, now: number): string {
  const ms = Date.parse(iso) - now;
  if (!(ms > 0)) return 'ya terminó';
  const min = Math.ceil(ms / 60000);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
  const d = Math.floor(h / 24);
  return h % 24 ? `${d} ${d === 1 ? 'día' : 'días'} ${h % 24} h` : `${d} ${d === 1 ? 'día' : 'días'}`;
}

/** What one person pays in all, by their place in the list: everyone the even share, the last one the remainder. */
export function personShare(v: Vaquita, index: number): number {
  if (v.heads < 1) return 0;
  if (v.total && v.total > 0) {
    const split = splitTotal(v.total, v.heads);
    return index >= v.heads - 1 ? split.last : split.each;
  }
  const n = v.mode === 'ONCE' ? 1 : (v.periods ?? 1);
  return Math.round(v.each * n * 100) / 100;
}

/** What one person pays in each payment: their own share between the payments, the last payment carrying the leftover cents. */
export function personInstallments(v: Vaquita, index: number): number[] {
  if (v.heads < 1) return [];
  const n = v.mode === 'ONCE' ? 1 : (v.periods ?? 1);
  const share = personShare(v, index);
  if (n === 1) return [share];
  const per = v.total ? Math.round((share / n) * 100) / 100 : v.each;
  const out = Array<number>(n).fill(per);
  out[n - 1] = Math.round((share - per * (n - 1)) * 100) / 100;
  return out;
}

/** What the creation form holds while it is typed: amounts and counts are still text, so an empty or
 * mistyped field is a missing one, not a zero. */
export type VaquitaFormInput = {
  kind: 'open' | 'fixed';
  name: string;
  total: string;
  each: string;
  byTotal: boolean;
  heads: string;
  /** Fee per person with no set number of people: whoever signs up before the time limit. */
  anyHeads?: boolean;
  mode: VaquitaMode;
  cadence?: Cadence;
  periods: string;
  start: string;
  hours: string;
};

/**
 * Whether the form is complete enough to show the review card: the same checks the creation route runs,
 * but on the typed text. Amounts go through `parseAmount` (cap of $1,000,000, no exponents), people through
 * the 2–100 rule, and a tanda start date must not be in the past. `missing` names what is still needed,
 * in the order the form asks for it, so the screen can say so.
 */
export function formReady(input: VaquitaFormInput, today: string): { ok: boolean; missing: string[] } {
  const missing: string[] = [];
  if (input.name.trim().length < 2) missing.push('el nombre');
  if (input.kind === 'open') {
    if (!(parseAmount(input.total) > 0)) missing.push('el total a repartir');
    if (!Number.isInteger(Number(input.hours)) || Number(input.hours) < 1) missing.push('el tiempo para apuntarse');
  } else {
    if (input.byTotal) {
      if (!(parseAmount(input.total) > 0)) missing.push('el total');
    } else if (!(parseAmount(input.each) > 0)) {
      missing.push('la cuota por persona');
    }
    if (!input.byTotal && input.anyHeads) {
      if (!Number.isInteger(Number(input.hours)) || Number(input.hours) < 1) missing.push('el tiempo para apuntarse');
    } else {
      const heads = Number(input.heads);
      if (!Number.isInteger(heads) || heads < MIN_HEADS || heads > MAX_HEADS) missing.push(`el número de personas (de ${MIN_HEADS} a ${MAX_HEADS})`);
    }
  }
  if (input.mode === 'TANDA') {
    if (input.cadence !== 'WEEKLY' && input.cadence !== 'BIWEEKLY' && input.cadence !== 'MONTHLY') missing.push('cada cuánto se paga');
    const periods = Number(input.periods);
    if (!Number.isInteger(periods) || periods < 2 || periods > 52) missing.push('cuántos pagos (al menos 2)');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.start)) missing.push('el primer día de pago');
    else if (input.start < today) missing.push('el primer día de pago (no puede ser una fecha pasada)');
  }
  return { ok: missing.length === 0, missing };
}

/** What one person pays in each payment. The last one carries the leftover cents, so the payments add up to their share. */
export function installments(v: Vaquita): number[] {
  return personInstallments(v, 0);
}

/** The pending charges one person gets: one per payment. `personIndex` is their place in the list (0-based):
 * the last person carries the leftover cents, so all the charges together add up to the total. */
export function chargeRows(v: Vaquita, today: string, personIndex = 0) {
  const dates = schedule(v, today);
  const amounts = personInstallments(v, personIndex);
  return dates.map((dueOn, i) => ({
    concept: v.name, amount: amounts[i], month: dueOn.slice(0, 7), dueOn, period: i + 1, confirmsPlace: i === 0,
  }));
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
}, today: string = todayMx(Date.now()), opts: {
  /** Set when the vaquita already exists and is only being rebuilt (read back, closed, one more person):
   * its first payment day has legitimately passed by then, so the past-date check does not apply.
   * Creation always leaves it unset. */
  allowPastStart?: boolean;
} = {}): { ok: true; vaquita: Vaquita } | { ok: false; error: string } {
  const name = input.name.trim().replace(/\s+/g, ' ');
  if (name.length < 2) return { ok: false, error: 'Escribe el nombre de la vaquita.' };
  if (!Number.isInteger(input.heads) || input.heads < 1 || input.heads > MAX_HEADS) return { ok: false, error: `Escribe cuántas personas son: un número entero de 1 a ${MAX_HEADS}.` };
  let each = input.each ?? 0;
  let total = input.total;
  if (total !== undefined && !(total > 0) && !(each > 0)) return { ok: false, error: Number.isNaN(total) ? 'Escribe el total a repartir.' : 'El total tiene que ser mayor a $0.' };
  if (input.each !== undefined && !(each > 0) && !(total != null && total > 0)) return { ok: false, error: Number.isNaN(each) ? 'Escribe cuánto paga cada persona.' : 'Lo que paga cada persona tiene que ser mayor a $0.' };
  if (total != null && total > MAX_AMOUNT) return { ok: false, error: `El total no puede pasar de ${pesos(MAX_AMOUNT)}.` };
  if (each > MAX_AMOUNT) return { ok: false, error: `Lo que paga cada persona no puede pasar de ${pesos(MAX_AMOUNT)}.` };
  if (total != null && total > 0) {
    const split = splitTotal(total, input.heads);
    if (!(split.each > 0)) return { ok: false, error: 'El total no alcanza para repartirlo.' };
    each = split.each;
  }
  if (!(each > 0)) return { ok: false, error: 'Escribe cuánto paga cada persona.' };
  if (input.mode === 'TANDA') {
    const bad = tandaError(input, today, opts.allowPastStart);
    if (bad) return { ok: false, error: bad };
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

/** The whole calculation in words: "$2,500 ÷ 5 = $500 por persona · $500 ÷ 4 = $125". Empty when no total was typed. */
export function fullEquation(v: Vaquita): string {
  if (!v.total) return '';
  const split = splitTotal(v.total, v.heads);
  const n = v.mode === 'ONCE' ? 1 : (v.periods ?? 1);
  return n > 1 ? `${split.equation} por persona · ${pesos(split.each)} ÷ ${n} = ${pesos(v.each)}` : split.equation;
}

/** A saved open signup has a total to split, or else a fee per person. */
const openAmount = (raw: Partial<Vaquita>) => (
  typeof raw.total !== 'number' && Number(raw.each) > 0 ? { each: Number(raw.each) } : { total: Number(raw.total) }
);

export function parseVaquita(json: string | null | undefined, today: string = todayMx(Date.now())): Vaquita | null {
  if (!json) return null;
  try {
    const raw = JSON.parse(json) as Partial<Vaquita>;
    if (typeof raw.signupUntil === 'string') {
      const mode = raw.mode === 'TANDA' ? 'TANDA' : 'ONCE';
      const common = { name: String(raw.name ?? ''), mode: mode as VaquitaMode, cadence: raw.cadence, periods: raw.periods, start: raw.start };
      if (!raw.closedAt) {
        const open = buildOpenVaquita({ ...common, ...openAmount(raw), until: raw.signupUntil }, today, { allowPastStart: true });
        return open.ok ? open.vaquita : null;
      }
      if (!(Number(raw.heads) >= 1)) {
        // Closed with nobody signed up: kept so the organizer sees what happened.
        const empty = buildOpenVaquita({ ...common, ...openAmount(raw), until: raw.signupUntil }, today, { allowPastStart: true });
        return empty.ok ? { ...empty.vaquita, closedAt: raw.closedAt } : null;
      }
    }
    const built = buildVaquita({
      name: String(raw.name ?? ''),
      heads: Number(raw.heads),
      mode: raw.mode === 'TANDA' ? 'TANDA' : 'ONCE',
      total: typeof raw.total === 'number' ? raw.total : undefined,
      each: typeof raw.each === 'number' ? raw.each : undefined,
      cadence: raw.cadence,
      periods: raw.periods,
      start: raw.start,
    }, today, { allowPastStart: true });
    if (!built.ok) return null;
    return typeof raw.signupUntil === 'string' ? { ...built.vaquita, signupUntil: raw.signupUntil, closedAt: raw.closedAt } : built.vaquita;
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
  const when = v.cadence === 'WEEKLY' ? 'cada semana' : v.cadence === 'BIWEEKLY' ? 'cada dos semanas' : 'cada mes';
  if (v.signupUntil && !v.closedAt) {
    if (v.total) return 'Se reparte entre quienes se apunten';
    return v.mode === 'ONCE' ? `${pesos(v.each)} por persona` : `${v.periods} pagos de ${pesos(v.each)} por persona, ${when}`;
  }
  if (v.signupUntil && v.heads < 1) return 'Nadie se apuntó';
  if (v.mode === 'ONCE') return `Un solo pago de ${pesos(v.each)}`;
  return `${v.periods} pagos de ${pesos(v.each)}, ${when}`;
}

export function acceptJoin(input: JoinInput): { ok: true } | { ok: false; error: string } {
  const name = input.name.trim().replace(/\s+/g, ' ');
  const tel = input.tel.replace(/\D/g, '');
  if (name.length < 2 || name.length > 60) return { ok: false, error: 'Escribe tu nombre.' };
  if (!/^[0-9]{10}$/.test(tel)) return { ok: false, error: 'Tu WhatsApp debe tener 10 números, sin espacios ni guiones.' };
  if (!input.accept) return { ok: false, error: 'Marca la casilla para aceptar el monto y cómo se paga.' };
  return { ok: true };
}

function pickTotal(charged: number, useplan: boolean, planned?: { total: number }): number {
  return useplan && planned ? planned.total : charged;
}

/** What a vaquita with fixed people will collect in all: the total, or each share times people and payments. */
export function plannedTotal(v: Vaquita): { total: number; heads: number } {
  const total = v.total && v.total > 0 ? v.total : Math.round(v.each * (v.periods ?? 1) * v.heads * 100) / 100;
  return { total, heads: v.heads };
}

export type Progress = { paid: number; total: number; done: number; heads: number; money: string; count: string; ratio: number };

/** Progress from the charges that exist. A person counts as done when every one of their charges is paid. */
export function progress(
  peopleIds: string[],
  charges: { personId: string; amount: number; status?: string | null }[],
  /** What the vaquita says it will collect, used while no charges exist yet (so it does not read "$0 de $0"). */
  planned?: { total: number; heads: number },
): Progress {
  const mine = charges.filter((c) => peopleIds.includes(c.personId));
  const paid = mine.filter((c) => c.status === 'PAID').reduce((n, c) => n + c.amount, 0);
  const charged = mine.reduce((n, c) => n + c.amount, 0);
  const useplan = charged === 0 && !!planned && planned.total > 0;
  const total = pickTotal(charged, useplan, planned);
  const headCount = useplan ? Math.max(peopleIds.length, planned!.heads) : peopleIds.length;
  const done = peopleIds.filter((id) => {
    const rows = mine.filter((c) => c.personId === id);
    return rows.length > 0 && rows.every((c) => c.status === 'PAID');
  }).length;
  return {
    paid,
    total,
    done,
    heads: headCount,
    money: `${pesos(paid)} de ${pesos(total)}`,
    count: `${done} / ${headCount}`,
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

export type GroupRow = { name: string; amount: number; paid: boolean; payUrl: string; waiting?: boolean };

/** Public group page. Lists who paid. Never includes a CLABE or account number. */
export function groupPageHtml(opts: { title: string; rows: GroupRow[]; style: string; font: string; note?: string; summary?: string; joinUrl?: string }): string {
  const everyonePaid = opts.rows.length > 0 && opts.rows.every((r) => r.paid);
  const rows = opts.rows.map((r) => (
    `<li class="row"><span>${esc(r.name)}</span>` +
    (r.paid
      ? `<span class="pill paid">Pagado</span>`
      : `<a class="pill wait" href="${esc(r.payUrl)}">${r.waiting ? 'Apuntado' : 'Pendiente'}</a>`) +
    `</li>`
  )).join('');
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${opts.font}<title>${esc(opts.title)}</title><style>${opts.style}</style></head><body><main><section class="stage${everyonePaid ? ' done' : ''}">${characterSvg(everyonePaid ? 'millonario' : 'cobrador')}</section><p class="kicker">La vaquita</p><h1>${esc(opts.title)}</h1>${opts.note ? `<p class="ok">${esc(opts.note)}</p>` : ''}${opts.summary ? `<p class="soft">${esc(opts.summary)}</p>` : ''}${rows ? `<ul class="rows">${rows}</ul>` : `<p class="soft">Todavía no hay nadie en la lista.${opts.joinUrl ? '' : ' Quien organiza la vaquita la irá llenando.'}</p>`}${opts.joinUrl ? `<p><a class="pill wait" href="${esc(opts.joinUrl)}">Apuntarme</a></p>` : ''}<p class="soft">Cada quien paga desde su propio enlace. Aquí no aparece ninguna cuenta bancaria.</p></main></body></html>`;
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
