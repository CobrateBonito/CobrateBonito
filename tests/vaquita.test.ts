import test from 'node:test';
import assert from 'node:assert/strict';
import { maskedAccount } from '../src/model.ts';
import {
  acceptJoin, buildOpenVaquita, buildVaquita, chargeRows, finishSignup, formReady, fullEquation, groupPageHtml, installments, parseVaquita, payLinkState, pesos, personInstallments, personShare, plannedTotal, progress, QR_EXPIRED_COPY, QR_TTL_MS,
  remindAll, remindOne, schedule, scheduleLabel, splitTotal, type VaquitaFormInput,
} from '../src/vaquita.ts';

test('split: 1080 between 6 is 180, and the equation says so', () => {
  const s = splitTotal(1080, 6);
  assert.equal(s.each, 180);
  assert.equal(s.last, 180);
  assert.equal(s.equation, '$1,080 ÷ 6 = $180');
});

test('split: the last person carries the leftover cents', () => {
  const s = splitTotal(100, 3);
  assert.equal(s.each, 33.33);
  assert.equal(s.last, 33.34);
  assert.equal(Math.round((s.each * 2 + s.last) * 100) / 100, 100);
});

test('pesos hides cents when they are zero', () => {
  assert.equal(pesos(180), '$180');
  assert.equal(pesos(33.3), '$33.30');
});

test('tanda: weekly, biweekly and monthly dates', () => {
  const base = { name: 'Pizzas', each: 180, heads: 6, mode: 'TANDA' as const, periods: 3, start: '2026-01-05' };
  assert.deepEqual(schedule({ ...base, cadence: 'WEEKLY' }), ['2026-01-05', '2026-01-12', '2026-01-19']);
  assert.deepEqual(schedule({ ...base, cadence: 'BIWEEKLY' }), ['2026-01-05', '2026-01-19', '2026-02-02']);
  assert.deepEqual(schedule({ ...base, cadence: 'MONTHLY' }), ['2026-01-05', '2026-02-05', '2026-03-05']);
  assert.equal(scheduleLabel({ ...base, cadence: 'MONTHLY' }), '3 pagos de $180, cada mes');
});

test('once: a single payment and a single date', () => {
  const v = buildVaquita({ name: 'Pizzas', heads: 6, mode: 'ONCE', total: 1080 });
  assert.equal(v.ok, true);
  if (!v.ok) return;
  assert.equal(v.vaquita.each, 180);
  assert.deepEqual(schedule(v.vaquita, '2026-03-01'), ['2026-03-01']);
  assert.equal(scheduleLabel(v.vaquita), 'Un solo pago de $180');
});

test('join: name, WhatsApp and an explicit yes', () => {
  assert.equal(acceptJoin({ name: 'Beto', tel: '55 0000 0001', accept: true }).ok, true);
  assert.equal(acceptJoin({ name: 'B', tel: '5500000001', accept: true }).ok, false);
  assert.equal(acceptJoin({ name: 'Beto', tel: '550', accept: true }).ok, false);
  const no = acceptJoin({ name: 'Beto', tel: '5500000001', accept: false });
  assert.equal(no.ok, false);
});

test('progress: five of six paid is 900 of 1080', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
  const charges = ids.map((id, i) => ({ personId: id, amount: 180, status: i < 5 ? 'PAID' : 'PENDING' }));
  const p = progress(ids, charges);
  assert.equal(p.money, '$900 de $1,080');
  assert.equal(p.count, '5 / 6');
  assert.equal(p.ratio, 900 / 1080);
});

test('reminders name the amount and the vaquita, and the group one lists who owes', () => {
  assert.equal(remindOne('Pizzas', 180, 'https://ejemplo.test/p/abc'), 'Te falta pagar $180 de Pizzas. https://ejemplo.test/p/abc');
  const all = remindAll('Pizzas', [{ name: 'Beto', amount: 180 }], 'https://ejemplo.test/p/grupo');
  assert.match(all, /Beto: \$180/);
  assert.match(all, /Pizzas/);
  assert.match(all, /grupo/);
});

test('group page lists pills and links, and never a CLABE', () => {
  const html = groupPageHtml({
    title: 'Pizzas',
    style: '',
    font: '',
    rows: [
      { name: 'Ana', amount: 180, paid: true, payUrl: 'https://ejemplo.test/p/ana' },
      { name: 'Beto', amount: 180, paid: false, payUrl: 'https://ejemplo.test/p/beto' },
    ],
  });
  assert.match(html, /Pagado/);
  assert.match(html, /Pendiente/);
  assert.match(html, /https:\/\/ejemplo\.test\/p\/beto/);
  assert.equal(/clabe|012180/i.test(html), false);
  assert.equal(html.includes('<script'), false);
});

test('a pay link dies at 7 days, and the QR inside it dies after 24 hours', () => {
  const sent = Date.parse('2026-03-01T12:00:00Z');
  const shareEnd = sent + 7 * 24 * 60 * 60 * 1000;
  assert.equal(payLinkState(sent + 1000, shareEnd, sent), 'ok');
  assert.equal(payLinkState(sent + QR_TTL_MS, shareEnd, sent), 'qr-dead');
  assert.equal(payLinkState(shareEnd, shareEnd, sent), 'share-dead');
  assert.match(QR_EXPIRED_COPY, /QR nuevo/);
});

test('tanda: the total is split between people first, then between the payments', () => {
  const built = buildVaquita({ name: 'Viaje', heads: 5, mode: 'TANDA', total: 2500, cadence: 'MONTHLY', periods: 4, start: '2026-12-10' }, '2026-12-06');
  assert.equal(built.ok, true);
  if (!built.ok) return;
  const v = built.vaquita;
  assert.equal(v.each, 125);
  assert.deepEqual(installments(v), [125, 125, 125, 125]);
  assert.equal(scheduleLabel(v), '4 pagos de $125, cada mes');
  assert.equal(fullEquation(v), '$2,500 ÷ 5 = $500 por persona · $500 ÷ 4 = $125');
});

test('tanda: the payments always add up to the share, down to the cent', () => {
  // Two people now: one person is below the 2–100 floor, so the share is $50, not $100.
  const built = buildVaquita({ name: 'Cena', heads: 2, mode: 'TANDA', total: 100, cadence: 'WEEKLY', periods: 3, start: '2026-12-10' }, '2026-12-06');
  assert.equal(built.ok, true);
  if (!built.ok) return;
  const list = installments(built.vaquita);
  assert.deepEqual(list, [16.67, 16.67, 16.66]);
  assert.equal(Math.round(list.reduce((a, b) => a + b, 0) * 100) / 100, 50);
});

test('a vaquita saved with the old amount is recalculated when it is read', () => {
  const saved = JSON.stringify({ name: 'Viaje', mode: 'TANDA', each: 500, heads: 5, total: 2500, cadence: 'MONTHLY', periods: 4, start: '2026-12-10' });
  assert.equal(parseVaquita(saved, '2026-12-06')?.each, 125);
});

test('a stored tanda whose start already passed still reads back', () => {
  // The past-date check is for creation only: a tanda that is already running must not vanish when it is read.
  const saved = JSON.stringify({ name: 'Viaje', mode: 'TANDA', each: 500, heads: 5, total: 2500, cadence: 'MONTHLY', periods: 4, start: '2026-12-01' });
  assert.equal(parseVaquita(saved, '2026-12-06')?.each, 125);
});

test('a once vaquita and a tanda without a total keep their amount', () => {
  const once = buildVaquita({ name: 'Pizzas', heads: 6, mode: 'ONCE', total: 1080 });
  assert.equal(once.ok && fullEquation(once.vaquita), '$1,080 ÷ 6 = $180');
  const free = buildVaquita({ name: 'Tanda', heads: 4, mode: 'TANDA', each: 200, cadence: 'WEEKLY', periods: 3, start: '2026-12-10' }, '2026-12-06');
  assert.equal(free.ok && installments(free.vaquita).join(), '200,200,200');
});

test('group page with nobody yet says so, shows the summary and offers to sign up', () => {
  const html = groupPageHtml({ title: 'Cena', rows: [], style: '', font: '', summary: 'Total a repartir: $100.', joinUrl: 'https://ejemplo.test/?i=abc' });
  assert.match(html, /Todavía no hay nadie en la lista/);
  assert.match(html, /Total a repartir: \$100\./);
  assert.match(html, /href="https:\/\/ejemplo\.test\/\?i=abc"[^>]*>Apuntarme/);
  assert.doesNotMatch(groupPageHtml({ title: 'Cena', rows: [], style: '', font: '' }), /Apuntarme/);
});

test('progress before any charge exists shows the planned total and people, not $0 de $0', () => {
  const v = buildVaquita({ name: 'Cena', heads: 4, mode: 'ONCE', total: 100 });
  assert.ok(v.ok);
  if (!v.ok) return;
  const p = progress(['a', 'b', 'c', 'd'], [], plannedTotal(v.vaquita));
  assert.equal(p.money, '$0 de $100');
  assert.equal(p.count, '0 / 4');
});

test('validation says what is wrong and the limits', () => {
  const base = { name: 'Cena', mode: 'ONCE' as const };
  const err = (x: Parameters<typeof buildVaquita>[0]) => { const r = buildVaquita(x); return r.ok ? '' : r.error; };
  assert.match(err({ ...base, heads: 4, total: -100 }), /total tiene que ser mayor/);
  assert.match(err({ ...base, heads: 4, total: NaN }), /Escribe el total/);
  for (const heads of [0, 1.5, 100000]) assert.match(err({ ...base, heads, total: 100 }), /de 1 a 100/);
  assert.match(err({ ...base, heads: 4, each: 0 }), /mayor a \$0/);
  assert.equal(err({ ...base, heads: 4, total: 100 }), '');
});

const TODAY = '2026-12-06';
const fixedForm = (over: Partial<VaquitaFormInput> = {}): VaquitaFormInput => ({
  kind: 'fixed', name: 'Pizzas', total: '1080', each: '', byTotal: true, heads: '6',
  mode: 'ONCE', cadence: 'MONTHLY', periods: '4', start: '2026-12-13', hours: '24', ...over,
});

test('formReady: the create button stays off until the form is complete', () => {
  assert.equal(formReady({ ...fixedForm(), name: '' }, TODAY).ok, false);
  assert.match(formReady({ ...fixedForm(), name: '' }, TODAY).missing.join(), /el nombre/);
  assert.match(formReady({ ...fixedForm(), total: '' }, TODAY).missing.join(), /el total/);
  assert.match(formReady({ ...fixedForm(), heads: '' }, TODAY).missing.join(), /el número de personas/);
  assert.equal(formReady(fixedForm(), TODAY).ok, true);
  // By quota instead of a total: the quota decides.
  assert.equal(formReady(fixedForm({ byTotal: false, total: '', each: '180' }), TODAY).ok, true);
  assert.equal(formReady(fixedForm({ byTotal: false, total: '', each: '' }), TODAY).ok, false);
  // Open signup: no head count, but a total and a time limit.
  assert.equal(formReady({ ...fixedForm(), kind: 'open', heads: '' }, TODAY).ok, true);
  assert.equal(formReady({ ...fixedForm(), kind: 'open', total: '' }, TODAY).ok, false);
});

test('formReady: people stay between 2 and 100', () => {
  for (const heads of ['1', '0', '101', '2.5', 'seis']) assert.equal(formReady(fixedForm({ heads }), TODAY).ok, false);
  for (const heads of ['2', '6', '100']) assert.equal(formReady(fixedForm({ heads }), TODAY).ok, true);
});

test('formReady: amounts go through parseAmount — exponents and the $1,000,000 cap are not amounts', () => {
  for (const total of ['1e3', '1000001', '1,000,001', '-5', '']) assert.equal(formReady(fixedForm({ total }), TODAY).ok, false);
  for (const total of ['1080', '1,080', '$1,080', '1000000']) assert.equal(formReady(fixedForm({ total }), TODAY).ok, true);
});

test('formReady: a tanda start date in the past is not ready', () => {
  const tanda = { mode: 'TANDA' as const, cadence: 'MONTHLY' as const, periods: '4', start: '2026-12-05' };
  const past = formReady(fixedForm(tanda), TODAY);
  assert.equal(past.ok, false);
  assert.match(past.missing.join(), /fecha pasada/);
  assert.equal(formReady(fixedForm({ ...tanda, start: '2026-12-06' }), TODAY).ok, true);
  assert.equal(formReady(fixedForm({ ...tanda, start: '2026-12-13' }), TODAY).ok, true);
});

test('buildVaquita refuses a past tanda start and an amount over the cap, on both routes', () => {
  const past = buildVaquita({ name: 'Cena', heads: 4, mode: 'TANDA', total: 100, cadence: 'WEEKLY', periods: 3, start: '2026-12-05' }, TODAY);
  assert.equal(past.ok, false);
  if (!past.ok) assert.match(past.error, /ya pasó/);
  const big = buildVaquita({ name: 'Cena', heads: 4, mode: 'ONCE', total: 1_000_001 });
  assert.equal(big.ok, false);
  if (!big.ok) assert.match(big.error, /no puede pasar de \$1,000,000/);
  const bigEach = buildVaquita({ name: 'Cena', heads: 4, mode: 'ONCE', each: 1_000_001 });
  assert.equal(bigEach.ok, false);
  const bigOpen = buildOpenVaquita({ name: 'Cena', total: 1_000_001, until: '2026-12-07T18:00:00Z', mode: 'ONCE' });
  assert.equal(bigOpen.ok, false);
  const pastOpen = buildOpenVaquita({ name: 'Cena', total: 100, until: '2026-12-07T18:00:00Z', mode: 'TANDA', cadence: 'WEEKLY', periods: 2, start: '2026-12-05' }, TODAY);
  assert.equal(pastOpen.ok, false);
});

test('the last person carries the leftover cents, so the charges add up to the total', () => {
  const built = buildVaquita({ name: 'Cena', heads: 3, mode: 'ONCE', total: 100 }, TODAY);
  assert.ok(built.ok);
  if (!built.ok) return;
  const v = built.vaquita;
  assert.equal(personShare(v, 0), 33.33);
  assert.equal(personShare(v, 2), 33.34);
  assert.equal(chargeRows(v, TODAY, 0)[0].amount, 33.33);
  assert.equal(chargeRows(v, TODAY, 2)[0].amount, 33.34);
  const all = [0, 1, 2].flatMap((i) => chargeRows(v, TODAY, i).map((r) => r.amount));
  assert.equal(Math.round(all.reduce((a, b) => a + b, 0) * 100) / 100, 100);
});

test('the last person carries the leftover cents in a tanda too', () => {
  const built = buildVaquita({ name: 'Cena', heads: 3, mode: 'TANDA', total: 100, cadence: 'WEEKLY', periods: 2, start: '2026-12-10' }, TODAY);
  assert.ok(built.ok);
  if (!built.ok) return;
  const v = built.vaquita;
  assert.deepEqual(personInstallments(v, 0), [16.67, 16.66]);
  assert.deepEqual(personInstallments(v, 2), [16.67, 16.67]);
  const all = [0, 1, 2].flatMap((i) => personInstallments(v, i));
  assert.equal(Math.round(all.reduce((a, b) => a + b, 0) * 100) / 100, 100);
});

test('review: the card data adds up — name, total, people, share, mode and masked account', () => {
  const built = buildVaquita({ name: 'Pizzas', heads: 3, mode: 'ONCE', total: 100 }, TODAY);
  assert.ok(built.ok);
  if (!built.ok) return;
  const v = built.vaquita;
  assert.equal(v.name, 'Pizzas');
  assert.equal(v.total, 100);
  assert.equal(v.heads, 3);
  assert.equal(v.each, 33.33);
  assert.equal(personShare(v, 2), 33.34);
  assert.equal(v.mode, 'ONCE');
  // What the card shows for the account: alias and last 4 digits only, never the whole CLABE.
  const account = { id: 'a1', alias: 'Cuenta Pey de pruebas', legalName: 'Prueba', clabe: '012180000000002429', entity: 'PERSON' as const };
  assert.equal(maskedAccount(account), 'Cuenta Pey de pruebas ••••2429');
  assert.equal(maskedAccount(account).includes('01218000000000'), false);
});

test('fee per person with no set number of people: open, then everyone who signed up pays the fee', () => {
  const now = Date.parse('2026-06-01T12:00:00Z');
  const until = '2026-06-02T12:00:00.000Z';
  const open = buildOpenVaquita({ name: 'Posada', each: 150, until, mode: 'ONCE' }, '2026-06-01');
  assert.ok(open.ok);
  assert.equal(open.vaquita.total, undefined);
  const saved = parseVaquita(JSON.stringify(open.vaquita), '2026-06-01')!;
  assert.equal(saved.each, 150);
  assert.equal(saved.heads, 0);
  assert.equal(scheduleLabel(saved), '$150 por persona');

  const closed = finishSignup(saved, 7, now)!;
  assert.equal(closed.heads, 7);
  assert.equal(plannedTotal(closed).total, 1050);
  assert.equal(chargeRows(closed, '2026-06-01', 6)[0].amount, 150);
  assert.equal(parseVaquita(JSON.stringify(closed), '2026-06-03')!.each, 150);

  const nobody = finishSignup(saved, 0, now)!;
  assert.equal(parseVaquita(JSON.stringify(nobody), '2026-06-03')!.heads, 0);
});

test('a tanda with a fee per person charges the fee in every payment', () => {
  const open = buildOpenVaquita({ name: 'Tanda', each: 100, until: '2026-06-02T12:00:00Z', mode: 'TANDA', cadence: 'WEEKLY', periods: 3, start: '2026-06-05' }, '2026-06-01');
  assert.ok(open.ok);
  assert.equal(scheduleLabel(open.vaquita), '3 pagos de $100 por persona, cada semana');
  const closed = finishSignup(open.vaquita, 4, Date.parse('2026-06-03T00:00:00Z'))!;
  assert.deepEqual(chargeRows(closed, '2026-06-03').map((r) => r.amount), [100, 100, 100]);
});

test('a signup link asks for the total or for the fee, whichever was chosen', () => {
  const input = { kind: 'open' as const, name: 'Posada', total: '', each: '150', byTotal: false, heads: '', mode: 'ONCE' as const, periods: '4', start: '2026-06-05', hours: '24' };
  assert.deepEqual(formReady(input, '2026-06-01'), { ok: true, missing: [] });
  assert.deepEqual(formReady({ ...input, each: '' }, '2026-06-01').missing, ['la cuota por persona']);
  assert.deepEqual(formReady({ ...input, byTotal: true }, '2026-06-01').missing, ['el total a repartir']);
});
