import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acceptJoin, buildVaquita, fullEquation, groupPageHtml, installments, parseVaquita, payLinkState, pesos, plannedTotal, progress, QR_EXPIRED_COPY, QR_TTL_MS,
  remindAll, remindOne, schedule, scheduleLabel, splitTotal,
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
  const built = buildVaquita({ name: 'Viaje', heads: 5, mode: 'TANDA', total: 2500, cadence: 'MONTHLY', periods: 4, start: '2026-12-10' });
  assert.equal(built.ok, true);
  if (!built.ok) return;
  const v = built.vaquita;
  assert.equal(v.each, 125);
  assert.deepEqual(installments(v), [125, 125, 125, 125]);
  assert.equal(scheduleLabel(v), '4 pagos de $125, cada mes');
  assert.equal(fullEquation(v), '$2,500 ÷ 5 = $500 por persona · $500 ÷ 4 = $125');
});

test('tanda: the payments always add up to the share, down to the cent', () => {
  const built = buildVaquita({ name: 'Cena', heads: 1, mode: 'TANDA', total: 100, cadence: 'WEEKLY', periods: 3, start: '2026-12-10' });
  assert.equal(built.ok, true);
  if (!built.ok) return;
  const list = installments(built.vaquita);
  assert.deepEqual(list, [33.33, 33.33, 33.34]);
  assert.equal(Math.round(list.reduce((a, b) => a + b, 0) * 100) / 100, 100);
});

test('a vaquita saved with the old amount is recalculated when it is read', () => {
  const saved = JSON.stringify({ name: 'Viaje', mode: 'TANDA', each: 500, heads: 5, total: 2500, cadence: 'MONTHLY', periods: 4, start: '2026-12-10' });
  assert.equal(parseVaquita(saved)?.each, 125);
});

test('a once vaquita and a tanda without a total keep their amount', () => {
  const once = buildVaquita({ name: 'Pizzas', heads: 6, mode: 'ONCE', total: 1080 });
  assert.equal(once.ok && fullEquation(once.vaquita), '$1,080 ÷ 6 = $180');
  const free = buildVaquita({ name: 'Tanda', heads: 4, mode: 'TANDA', each: 200, cadence: 'WEEKLY', periods: 3, start: '2026-12-10' });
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
