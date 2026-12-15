import test from 'node:test';
import assert from 'node:assert/strict';
import {
  currentPeriodCharge, dueLabel, ensurePersonalQr, isOverdue, peyPushBody, chosenPhone, phoneHint, pushPhones, qrSrc, missLimited, personalPayHtml, peyQrBody, qrIsValid, whoVerdict,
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
