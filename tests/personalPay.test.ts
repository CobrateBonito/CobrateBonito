import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chosenAmount, currentPeriodCharge, dueLabel, ensurePersonalQr, isOverdue, peyPushBody, chosenPhone, phoneHint, pushPhones, qrSrc, missLimited, personalPayHtml, peyQrBody, qrIsValid, whoVerdict, VOLUNTARY_MAX,
  type PeyQrBody, type QrCharge,
} from '../src/personalPay.ts';
import { pesos } from '../src/vaquita.ts';

const NOW = Date.parse('2026-06-01T12:00:00Z');

function charge(over: Partial<QrCharge> = {}): QrCharge {
  return {
    id: 'chg-current',
    personId: 'person-aaaa',
    status: 'PENDING',
    amount: 180,
    concept: 'Pizzas del viernes que se pasa de cuarenta caracteres',
    dueOn: '2026-06-01',
    period: 1,
    ...over,
  };
}

function memory(start: QrCharge) {
  let row = { ...start };
  const calls: PeyQrBody[] = [];
  let n = 0;
  const api = {
    calls,
    get row() { return row; },
    async ensure(now = NOW, nonce = 'n1') {
      return ensurePersonalQr({
        charges: [row],
        now,
        nonce,
        numRef: '1234567',
        bankAccountId: 'pey-acc',
        accountActive: true,
        getCharge: async () => row,
        compareAndLock: async (_id, token, at) => {
          await Promise.resolve();
          if (qrIsValid(row, at)) return 'lost';
          const held = row.qrLock && row.qrLock !== token && at - Number(row.qrLock.split(':')[0]) < 20_000;
          if (held) return 'lost';
          row = { ...row, qrLock: token };
          await Promise.resolve();
          return row.qrLock === token ? 'ok' : 'lost';
        },
        saveQr: async (_id, patch) => { row = { ...row, ...patch }; },
        clearLock: async () => { row = { ...row, qrLock: null }; },
        pey: async (body) => {
          calls.push(body);
          n += 1;
          return { id: `qr-${n}`, qrImage: `data:image/png;base64,IMG${n}` };
        },
      });
    },
  };
  return api;
}

test('a pending charge gets one QR, and opening the link again reuses it', async () => {
  const box = memory(charge());
  const first = await box.ensure();
  const second = await box.ensure(NOW + 1000, 'n2');
  assert.equal(first.kind, 'qr');
  assert.equal(second.kind, 'qr');
  if (first.kind === 'qr' && second.kind === 'qr') assert.equal(first.image, second.image);
  assert.equal(box.calls.length, 1);
  assert.equal(box.calls[0].metadata.chargeId, 'chg-current');
  assert.equal(box.calls[0].expiration, 86400);
  assert.equal(box.calls[0].concept.length <= 40, true);
  assert.equal(box.calls[0].bankAccountId, 'pey-acc');
});

test('two opens at once only ask Pey once', async () => {
  const box = memory(charge());
  const [a, b] = await Promise.all([box.ensure(NOW, 'a'), box.ensure(NOW, 'b')]);
  const kinds = [a.kind, b.kind].sort();
  assert.deepEqual(kinds, ['busy', 'qr']);
  assert.equal(box.calls.length, 1);
  const again = await box.ensure(NOW + 500, 'c');
  assert.equal(again.kind, 'qr');
  assert.equal(box.calls.length, 1);
});

test('an expired QR is created again', async () => {
  const box = memory(charge({
    sentAt: new Date(NOW - 25 * 60 * 60 * 1000).toISOString(),
    qrImage: 'data:image/png;base64,OLD',
  }));
  const made = await box.ensure();
  assert.equal(made.kind, 'qr');
  if (made.kind === 'qr') assert.equal(made.image, 'data:image/png;base64,IMG1');
  assert.equal(box.calls.length, 1);
  assert.equal(qrIsValid(box.row, NOW), true);
});

test('a paid charge does not ask Pey', async () => {
  const box = memory(charge({ status: 'PAID', qrImage: null }));
  const page = await box.ensure();
  assert.equal(page.kind, 'paid');
  assert.equal(box.calls.length, 0);
});

test('foreign and invalid ids are refused', () => {
  const ids = ['person-aaaa'];
  assert.equal(whoVerdict(ids, 'person-aaaa'), 'ok');
  assert.equal(whoVerdict(ids, 'person-bbbb'), 'foreign');
  assert.equal(whoVerdict(ids, ''), 'invalid');
  assert.equal(whoVerdict(ids, '../etc'), 'invalid');
  assert.equal(whoVerdict(ids, 'short'), 'invalid');
  assert.equal(missLimited(20), true);
  assert.equal(missLimited(19), false);
});

test('the current period is the earliest pending installment', () => {
  const picked = currentPeriodCharge([
    charge({ id: 'later', dueOn: '2026-07-01', period: 2 }),
    charge({ id: 'now', dueOn: '2026-06-01', period: 1 }),
    charge({ id: 'done', status: 'PAID', dueOn: '2026-05-01', period: 0 }),
  ]);
  assert.equal(picked?.id, 'now');
});

test('the pay page shows the QR or PAGADO and never a CLABE', () => {
  const clabe = '012180000000005719';
  const pending = personalPayHtml({
    name: 'Marta Díaz', title: 'Pizzas', style: '', font: '',
    pesos,
    page: { kind: 'qr', amount: 180, image: 'data:image/png;base64,ABC' },
  });
  const paid = personalPayHtml({
    name: 'Rosa', title: 'Pizzas', style: '', font: '', pesos,
    page: { kind: 'paid' },
  });
  assert.match(pending, /data:image\/png;base64,ABC/);
  assert.match(pending, /\$180/);
  assert.match(paid, /Pagado/);
  assert.equal(pending.includes(clabe), false);
  assert.equal(paid.includes(clabe), false);
  assert.equal(/clabe/i.test(pending + paid), false);
});

test('the notice shows amount and deadline, and turns Pey base64 into a picture', () => {
  const html = personalPayHtml({
    name: 'Marta Díaz', title: 'Pizzas', style: '', font: '', pesos, dueOn: '2026-12-10',
    page: { kind: 'qr', amount: 250, image: 'iVBORw0KGgo=' },
  });
  assert.match(html, /\$250/);
  assert.match(html, /10 de diciembre/);
  assert.match(html, /href="#pagar"/);
  assert.match(html, /src="data:image\/png;base64,iVBORw0KGgo="/);
  assert.equal(qrSrc('data:image/png;base64,ABC'), 'data:image/png;base64,ABC');
  assert.equal(dueLabel(null), '');
});

test('without a code the notice offers no pay button', () => {
  const html = personalPayHtml({ name: 'Marta', title: 'Pizzas', style: '', font: '', pesos, amount: 180, page: { kind: 'unavailable' } });
  assert.match(html, /\$180/);
  assert.equal(html.includes('PAGAR AHORA'), false);
});

test('the bank request goes to the registered phone, and the page only shows its last two digits', () => {
  const body = peyPushBody({ id: 'chg-1', amount: 250, concept: 'La comilona del viernes que se pasa de cuarenta caracteres' }, '5512345634', 'PEYACCOUNT', '1234567');
  assert.equal(body.phoneNumber, '5512345634');
  assert.equal(body.concept.length, 40);
  assert.deepEqual(body.metadata, { chargeId: 'chg-1' });
  assert.equal(phoneHint('5512345634'), '••••34');
  const html = personalPayHtml({
    name: 'Marta', title: 'Pizzas', style: '', font: '', pesos, amount: 250,
    page: { kind: 'qr', amount: 250, image: 'iVBORw0KGgo=' }, push: { phone: phoneHint('5512345634'), notice: 'sent' },
  });
  assert.match(html, /<form method="post">/);
  assert.match(html, /••••34/);
  assert.match(html, /Abre la app de tu banco y aprueba/);
  assert.equal(html.includes('5512345634'), false);
});

test('without the push option the page only has the QR', () => {
  const html = personalPayHtml({ name: 'Marta', title: 'Pizzas', style: '', font: '', pesos, page: { kind: 'qr', amount: 250, image: 'x' } });
  assert.equal(html.includes('<form'), false);
});

test('a deadline in the past shows El Desaparecido; a sent request shows El Puntual', () => {
  const base = { name: 'Ana Pérez', title: 'Cena', pesos: (n: number) => `$${n}`, page: { kind: 'qr' as const, image: 'AAAA', amount: 100 }, amount: 100, style: '', font: '' };
  const now = Date.parse('2026-12-05T12:00:00Z');
  assert.equal(isOverdue('2026-12-04', now), true);
  assert.equal(isOverdue('2026-12-05', now), false);
  assert.equal(isOverdue(null, now), false);
  assert.match(personalPayHtml({ ...base, dueOn: '2026-12-01', now }), /cartera vacía que se escapa/);
  assert.match(personalPayHtml({ ...base, dueOn: '2026-12-30', now, push: { phone: '•••• 1234', notice: 'sent' } }), /billete que señala su reloj/);
  assert.match(personalPayHtml({ ...base, dueOn: '2026-12-30', now }), /cartera asustada/);
});

test('the CoDi QR request carries the charge amount, a concept of at most 40 characters and the charge id', () => {
  const c = charge();
  const body = peyQrBody(c, 'bank-1', '1234567');
  assert.equal(body.concept.length, 40);
  assert.equal(body.concept, c.concept.slice(0, 40));
  assert.equal(body.amount, 180);
  assert.equal(body.numRef, '1234567');
  assert.equal(body.bankAccountId, 'bank-1');
  assert.equal(body.generateImage, true);
  assert.deepEqual(body.metadata, { chargeId: 'chg-current' });
  assert.equal(body.expiration, 24 * 60 * 60);
});

test('with another CoDi number the payer chooses where the request goes', () => {
  const phones = pushPhones('5500000009', ['5500000019', '5500000009', 'x']);
  assert.deepEqual(phones, ['5500000019', '5500000009']);
  assert.equal(chosenPhone(phones, 'n=1'), '5500000009');
  assert.equal(chosenPhone(phones, btoa('n=0'), true), '5500000019');
  assert.equal(chosenPhone(phones, undefined), '5500000019');
  assert.equal(chosenPhone(phones, 'n=7'), '5500000019');
  assert.equal(chosenPhone(phones, 'n=5512345678'), '5500000019', 'only a position, never a number');
  const html = personalPayHtml({
    name: 'Marta', title: 'Pizzas', style: '', font: '', pesos, amount: 250, page: { kind: 'qr', amount: 250, image: 'x' },
    push: { phone: phoneHint(phones[0]), choices: phones.map((tel) => ({ phone: phoneHint(tel), own: tel === '5500000009' })) },
  });
  assert.match(html, /value="0">PEDIR AL ••••19<\/button>/);
  assert.match(html, /value="1">PEDIR AL ••••09 \(TU WHATSAPP\)/);
  assert.equal(html.includes('5500000019'), false);
});

test('the paid page lists every payment, not one loose charge', () => {
  const html = personalPayHtml({
    name: 'Marta', title: 'Taller', style: '', font: '', pesos: (n: number) => `$${n}`, amount: 130, page: { kind: 'paid' },
    history: [{ concept: 'Mensualidad', month: '2026-12', amount: 130, paidAt: '2026-12-13T18:00:00Z' }, { concept: 'Inscripción', amount: 40 }],
  });
  assert.match(html, /Lo que ya pagaste/);
  assert.match(html, /Mensualidad · diciembre<br><small>Pagado el 13 de diciembre/);
  assert.match(html, /Total<\/dt><dd>\$170/);
  assert.doesNotMatch(html, /Tu aportación/);
});

// --- Voluntary cooperation: the person chooses the amount before a code exists ---

const suggestion = (c: QrCharge) => (c.concept.startsWith('Mensualidad') ? 130 : null);

test('a voluntary charge asks for the amount first and does not ask Pey', async () => {
  const box = memory(charge({ concept: 'Mensualidad de marzo', amount: 130 }));
  const page = await ensurePersonalQr({
    charges: [box.row], now: NOW, nonce: 'n', numRef: '1', bankAccountId: 'pey-acc', accountActive: true,
    getCharge: async () => box.row, compareAndLock: async () => 'ok', saveQr: async () => {}, clearLock: async () => {},
    voluntary: suggestion, pey: async (b) => { box.calls.push(b); return { id: 'x', qrImage: 'y' }; },
  });
  assert.deepEqual(page, { kind: 'amount', suggested: 130 });
  assert.equal(box.calls.length, 0);
});

test('a voluntary charge with a valid code shows that code, and a fixed charge never asks the amount', async () => {
  const sentAt = new Date(NOW - 1000).toISOString();
  const withCode = charge({ concept: 'Mensualidad de marzo', amount: 75, sentAt, qrImage: 'data:image/png;base64,Q' });
  const common = { now: NOW, nonce: 'n', numRef: '1', bankAccountId: 'pey-acc', accountActive: true, getCharge: async () => withCode, compareAndLock: async () => 'ok' as const, saveQr: async () => {}, clearLock: async () => {}, voluntary: suggestion, pey: async () => ({ id: 'x', qrImage: 'y' }) };
  const shown = await ensurePersonalQr({ ...common, charges: [withCode] });
  assert.deepEqual(shown, { kind: 'qr', amount: 75, image: 'data:image/png;base64,Q' });
  const fixed = memory(charge({ concept: 'Inscripción', amount: 40 }));
  const page = await ensurePersonalQr({ ...common, charges: [fixed.row], getCharge: async () => fixed.row, pey: async (b) => { fixed.calls.push(b); return { id: 'x', qrImage: 'y' }; } });
  assert.equal(page.kind, 'qr');
  assert.equal(fixed.calls.length, 1);
});

test('the amount typed is read as pesos and cents, and anything else is refused', () => {
  assert.equal(chosenAmount('amount=75'), 75);
  assert.equal(chosenAmount('amount=%2475.50'), 75.5);
  assert.equal(chosenAmount('amount=1%2C250'), 1250);
  assert.equal(chosenAmount('amount=12.345'), 12.35);
  assert.equal(chosenAmount(btoa('amount=40'), true), 40);
  for (const bad of ['amount=', 'amount=0', 'amount=-5', 'amount=abc', 'amount=0.5', `amount=${VOLUNTARY_MAX + 1}`, 'n=1']) {
    assert.equal(chosenAmount(bad), null, bad);
  }
});

test('the amount form suggests, accepts any amount, and never shows a code or an account', () => {
  const html = personalPayHtml({ name: 'Ana López', title: 'Danza', style: '', font: '', pesos, page: { kind: 'amount', suggested: 130 }, amount: 130 });
  assert.match(html, /name="amount"/);
  assert.match(html, /value="130"/);
  assert.match(html, /cooperación voluntaria/);
  assert.match(html, /\$130/);
  assert.doesNotMatch(html, /<img/);
  assert.doesNotMatch(html, /Tu aportación<\/p><p class="eq"/);
  assert.doesNotMatch(html, /role="alert"/);
  const wrong = personalPayHtml({ name: 'Ana', title: 'Danza', style: '', font: '', pesos, page: { kind: 'amount', suggested: 130 }, amountError: true });
  assert.match(wrong, /role="alert"/);
});

test('a voluntary code that expired unpaid asks for the amount again, so they can pay another day', async () => {
  const old = charge({ concept: 'Mensualidad de marzo', amount: 75, sentAt: new Date(NOW - 3 * 24 * 60 * 60 * 1000).toISOString(), qrImage: 'data:image/png;base64,OLD' });
  const page = await ensurePersonalQr({
    charges: [old], now: NOW, nonce: 'n', numRef: '1', bankAccountId: 'pey-acc', accountActive: true,
    getCharge: async () => old, compareAndLock: async () => 'ok', saveQr: async () => {}, clearLock: async () => {},
    voluntary: suggestion, pey: async () => ({ id: 'x', qrImage: 'y' }),
  });
  assert.deepEqual(page, { kind: 'amount', suggested: 130 });
});
