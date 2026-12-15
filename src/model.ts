import type { Plan } from './plans.ts';
import type { Vaquita } from './vaquita.ts';

export type Acc = {
  id: string;
  alias: string;
  legalName: string;
  clabe: string;
  entity: 'PERSON' | 'BUSINESS';
  peyId?: string | null;
  codiStatus?: 'PENDING' | 'PROCESSING' | 'ACTIVE' | 'ERROR' | null;
  errorMessage?: string | null;
  /** ISO time the account was sent to Pey for review. */
  registeredAt?: string | null;
  /** ISO time of the last status check with Pey (manual or automatic). */
  lastCheckedAt?: string | null;
};

export type PersonStatus = 'PENDING' | 'ENROLLED' | 'WAITLIST' | 'RELEASED';

/** Someone who helps a person pay: who they are, how they are related, and their WhatsApp. */
export type Helper = { tel: string; name: string; rel: string };

export type Per = {
  id: string;
  name: string;
  tel: string;
  /** Places: null means added by hand (counts as enrolled and never expires). */
  status?: PersonStatus | null;
  heldOn?: string | null; // ISO date the place was held or last extended
  via?: 'QR' | 'MANUAL' | null;
  helpers?: string[]; // 10-digit WhatsApp numbers of the people who help pay (1 to 3)
  helperInfo?: Helper[]; // the same people with name and relation (older rows only have the number)
  sendTo?: string | null; // number where they asked to receive codes and receipts
  consentShared?: boolean | null; // agreed that the helpers' numbers are kept
  projectId?: string | null;
  regAt?: string | null; // when they signed up through the QR
  emblem?: string | null; // id of the picture chosen from the bank (see emblems.ts)
  photo?: string | null; // small JPEG as a data URL, only with consent
  keyCode?: string | null; // NFC keychain code (see keyring.ts); empty = no keychain yet
  keyOn?: boolean | null; // false = switched off (lost)
  keyAt?: string | null; // when the current code was made
  self?: boolean | null; // the organizer, taking part in their own vaquita
  startMonth?: string | null; // groups with a monthly fee: first month (YYYY-MM) this person pays
  createdAt?: string | null;
};

/** What the collector types to add a person by hand (same data the person gives in the signup). */
export type NewPerson = {
  name: string;
  tel: string; // 10 digits
  emblem: string; // id of the drawing, or '' when a photo is used
  photo: string; // small JPEG data URL, only taken with permission; '' when none
  helpers: Helper[]; // 0 to 3, person 1 first
  sendTo: string; // number that receives codes and receipts
  consentShared: boolean; // the person agreed that the helpers' phones are kept
  /** The organizer adding themselves to their own vaquita. */
  self?: boolean;
  /** The organizer accepted recalculating while payment codes are still valid. */
  force?: boolean;
};

/** One row per collector: settings for places and the signup QR. */
export type Proj = {
  id: string;
  name?: string | null;
  /** Drawing of the project (src/projectIcons.ts). */
  icon?: string | null;
  open: boolean;
  /** Show who already joined on the public signup page. */
  showNames?: boolean | null;
  /** Hidden from the main list; the signup is closed. Everything is kept. */
  archived?: boolean | null;
  token: string;
  capacity: number;
  holdDays: number;
  monthlyConcept?: string | null;
  monthlyAmount?: number | null;
  accountId?: string | null;
  plans: Plan[]; // what is charged on joining: one-time and/or monthly for a number of months
  vaquita?: Vaquita | null;
  createdAt?: string | null; // the oldest project adopts rows created before projects existed
};

export type Chg = {
  id: string;
  personId: string;
  personName: string;
  tel: string;
  accountId: string;
  concept: string;
  amount: number;
  month: string;
  via?: 'CODI' | 'CASH' | null;
  status?: 'PENDING' | 'PAID' | null;
  transactionId?: string | null;
  /** The number the CoDi request was sent to (the person's own or one of their helpers). */
  pushTel?: string | null;
  paidAt?: string | null;
  /** When the payment code was sent (QR or CoDi request); null if it never was. */
  sentAt?: string | null;
  /** Set when a code sent before a correction was paid: the amount the charge had in the app at that moment. */
  correctedAmount?: number | null;
  /** Last change in the database; stands in for sentAt on charges sent before that field existed. */
  updatedAt?: string | null;
  /** A second payment that arrived for a charge already paid, and when the collector said it was solved. */
  extraAmount?: number | null;
  extraSettledAt?: string | null;
  extraPaidAt?: string | null;
  extraTx?: string | null;
  /** Cash payments written down and then removed (src/payments.ts). */
  cashLog?: (string | null)[] | null;
  sentAmount?: number | null;
  /** True for the monthly fee: only that payment confirms a place. */
  confirmsPlace?: boolean | null;
  projectId?: string | null;
  /** YYYY-MM-DD when this installment is due. Empty on charges created before vaquitas. */
  dueOn?: string | null;
  period?: number | null;
};

export type View =
  | { id: 'projects' }
  | { id: 'new-project' }
  | { id: 'home' }
  | { id: 'who'; page: number }
  | { id: 'person'; personId: string; page: number }
  | { id: 'charge'; chargeId: string }
  | { id: 'charge-more'; chargeId: string }
  | { id: 'charge-edit'; chargeId: string }
  | { id: 'cash'; chargeId: string }
  | { id: 'wait'; chargeId: string }
  | { id: 'qr'; chargeId: string; img: string }
  | { id: 'paid'; chargeId: string }
  | { id: 'receipt'; chargeId: string }
  | { id: 'people'; page?: number }
  | { id: 'person-data'; personId: string }
  | { id: 'person-edit'; personId: string; part: 'own' | 'helpers' | 'picture' }
  | { id: 'charge-to'; chargeId: string }
  | { id: 'add-person' }
  | { id: 'join-self' }
  | { id: 'new-charge'; personId: string }
  | { id: 'accounts'; page: number }
  | { id: 'account'; accountId: string }
  | { id: 'add-account' }
  | { id: 'more'; page?: number }
  | { id: 'access' }
  | { id: 'danger' }
  | { id: 'links' }
  | { id: 'end-project' }
  | { id: 'security' }
  | { id: 'privacy' }
  | { id: 'terms' }
  | { id: 'help' }
  | { id: 'send-qr'; chargeId: string; img: string }
  | { id: 'places' }
  | { id: 'seats'; page: number; only?: 'review' }
  | { id: 'seat'; personId: string }
  | { id: 'reg-qr' }
  | { id: 'places-settings' }
  | { id: 'report'; month: string }
  | { id: 'keyring-hub' }
  | { id: 'keyrings'; page: number }
  | { id: 'keyring'; personId: string }
  | { id: 'keyring-help' }
  | { id: 'keyring-write'; personId: string; mode: 'write' | 'erase' }
  | { id: 'key-tap'; kind: 'off' | 'unknown' | 'gone'; personId?: string }
  | { id: 'vaquita' }
  | { id: 'group' }
  | { id: 'owing'; page: number }
  | { id: 'settings' }
  | { id: 'guia'; paso: number; repaso?: boolean }
  | { id: 'loading' };

export type Kind = 'paid' | 'wait' | 'due' | 'bad';

/** Local month (Mexico), not UTC: with UTC the month flips at 6 pm on the last day. */
export const thisMonth = () => {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
};

export function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1 + delta, 1);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

export function monthName(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  const name = new Date(y, (m || 1) - 1, 1).toLocaleDateString('es-MX', { month: 'long' });
  return name.charAt(0).toLocaleUpperCase('es-MX') + name.slice(1);
}

export function money(n: number): string {
  return n.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });
}

/** A comma followed by exactly 3 digits is a thousands mark. Any other comma is a decimal. */
export const MAX_AMOUNT = 1_000_000;

export function parseAmount(raw: string): number {
  // Only digits, dots and commas (with an optional leading $). A sign, an exponent or a space is not an amount.
  let s = raw.trim().replace(/^\$\s*/, '');
  if (!/^[0-9][0-9.,]*$/.test(s)) return Number.NaN;
  const comma = s.lastIndexOf(',');
  const dot = s.lastIndexOf('.');
  if (comma >= 0 && dot >= 0) {
    s = comma > dot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (comma >= 0) {
    const parts = s.split(',');
    s = parts.length === 2 && parts[1].length === 3 ? s.replace(',', '') : s.replace(',', '.');
  }
  const n = Number(s);
  return Number.isFinite(n) && n <= MAX_AMOUNT ? n : Number.NaN;
}

/** In place of an account id: this charge is only ever collected in cash (no bank account, no code). */
export const CASH_ONLY = 'CASH';

export function ready(a: Acc | undefined): boolean {
  return !!a && !!a.peyId && a.codiStatus === 'ACTIVE';
}

export function chargeKind(c: Chg): Kind {
  if (c.status === 'PAID') return 'paid';
  if (c.transactionId) return 'wait';
  return 'due';
}

export function chargeWords(c: Chg): string {
  const k = chargeKind(c);
  if (k === 'paid') return c.via === 'CASH' ? 'Ya pagó, en efectivo' : 'Ya pagó, por celular';
  if (k === 'wait') return 'Esperando el pago';
  return 'Falta pagar';
}

export function accountWords(a: Acc): { kind: Kind; text: string } {
  if (a.codiStatus === 'ACTIVE') return { kind: 'paid', text: 'Lista para cobrar' };
  if (a.codiStatus === 'ERROR') return { kind: 'bad', text: 'Con error' };
  if (a.codiStatus === 'PROCESSING') return { kind: 'wait', text: 'En registro con Banxico' };
  if (a.codiStatus === 'PENDING' && a.peyId) return { kind: 'wait', text: 'Por enviarse a Banxico' };
  if (a.peyId) return { kind: 'wait', text: 'En revisión' };
  return { kind: 'due', text: 'Por confirmar' };
}

/** `Cuenta Pey de pruebas •••• 2429`: the alias with only the last 4 digits of the CLABE, never the whole number. */
export function maskedAccount(a: Acc): string {
  return `${a.alias} ••••${a.clabe.slice(-4)}`;
}

export function personWords(mine: Chg[]): { kind: Kind; text: string } {
  if (!mine.length) return { kind: 'due', text: 'Sin cobro este mes' };
  if (mine.every((c) => chargeKind(c) === 'paid')) return { kind: 'paid', text: 'Ya pagó' };
  if (mine.some((c) => chargeKind(c) === 'wait')) return { kind: 'wait', text: 'Esperando el pago' };
  return { kind: 'due', text: 'Falta pagar' };
}

export function pageOf<T>(items: T[], page: number): { rows: T[]; more: { page: number; label: string; hint: string } | null } {
  if (items.length <= 4) return { rows: items, more: null };
  const size = 3;
  const pages = Math.ceil(items.length / size);
  const p = ((page % pages) + pages) % pages;
  const last = p === pages - 1;
  return {
    rows: items.slice(p * size, p * size + size),
    more: {
      page: (p + 1) % pages,
      label: last ? 'Volver a las primeras' : 'Ver más',
      hint: `Hoja ${p + 1} de ${pages}`,
    },
  };
}
