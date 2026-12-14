import test from 'node:test';
import assert from 'node:assert/strict';
import { groupPageHtml, type GroupRow } from '../src/vaquita.ts';
import { missLimited, whoVerdict } from '../src/personalPay.ts';
import { isProbe, parseShareRequest } from '../src/links.ts';

// What the GROUP page shows, and what it NEVER shows. The page is public by design (§12 / §9 del
// documento de producto): anyone with the link sees it, so this file pins the boundary exactly.
//
// How the handler builds the rows (amplify/functions/share/handler.ts): each row is only
// { name, amount, paid, payUrl, waiting }. No telephone, no CLABE, no account, no email ever
// reaches the renderer. These tests guard that boundary: if anyone adds a field to what the
// page prints, the "never" tests below must fail first.

// The people behind the rows, with the sensitive values a leak would show. They live in the test
// data only: the renderer below never receives them.
const PEOPLE = [
  { id: 'person-ana', name: 'Ana', tel: '5512345678', clabe: '012180000000000001', amount: 187, paid: true },
  { id: 'person-beto', name: 'Beto', tel: '5598765432', clabe: '002180000000000002', amount: 187, paid: false },
];

/** Rows exactly as the share handler builds them from Person + Charge. */
function handlerRows(): GroupRow[] {
  return PEOPLE.map((p) => ({
    name: p.name,
    amount: p.amount,
    paid: p.paid,
    payUrl: `https://ejemplo.test/p/${p.id}`,
  }));
}

function page(rows: GroupRow[] = handlerRows(), over: { summary?: string; joinUrl?: string; note?: string } = {}) {
  return groupPageHtml({ title: 'Pizzas', style: '', font: '', rows, ...over });
}

test('group page shows each name with paid or pending, and a link to pay', () => {
  const html = page();
  assert.match(html, /Ana/);
  assert.match(html, /Beto/);
  assert.match(html, /Pagado/);
  assert.match(html, /Pendiente/);
  assert.match(html, /https:\/\/ejemplo\.test\/p\/person-beto/);
  assert.match(html, /Cada quien paga desde su propio enlace\. Aquí no aparece ninguna cuenta bancaria\./);
});

test('group page never shows a telephone or a CLABE', () => {
  const html = page();
  for (const p of PEOPLE) {
    assert.equal(html.includes(p.tel), false, `telephone ${p.tel} must not appear`);
    assert.equal(html.includes(p.clabe), false, `CLABE ${p.clabe} must not appear`);
  }
  assert.doesNotMatch(html, /clabe/i);
  assert.doesNotMatch(html, /tel[eé]fono/i);
  // The rows themselves (names + pills + links) must hold no number that looks like a phone or a
  // CLABE. The check runs on the list markup only: the character picture is base64 and would trip
  // any digit-count pattern on the whole page.
  const rows = html.match(/<ul class="rows">[\s\S]*?<\/ul>/)?.[0] ?? '';
  assert.notEqual(rows, '', 'the page must render the rows list');
  assert.doesNotMatch(rows, /\d{10}/);
  assert.doesNotMatch(rows, /\d{18}/);
});

test('group page shows the shared total in the summary, but not each person amount', () => {
  // Finding (Sprint 3): the row carries `amount`, but the renderer does not print it — the page
  // shows name + paid/pending only. The summary may carry the shared total (by design), so this
  // pins the per-person amount as NOT rendered. If the team decides the amount SHOULD show, this
  // test is the place that decision lands.
  const html = page([], { summary: 'Total a repartir: $374. Se divide entre quienes se apunten.' });
  assert.match(html, /Total a repartir: \$374/);
  const withRows = page();
  const rows = withRows.match(/<ul class="rows">[\s\S]*?<\/ul>/)?.[0] ?? '';
  assert.notEqual(rows, '', 'the page must render the rows list');
  assert.equal(rows.includes('187'), false, 'per-person amount 187 must not be printed in the rows');
});

test('group page with nobody yet says so and offers to sign up when open', () => {
  const html = page([], { summary: 'Total a repartir: $100.', joinUrl: 'https://ejemplo.test/?i=abc' });
  assert.match(html, /Todavía no hay nadie en la lista/);
  assert.match(html, /Apuntarme/);
  assert.doesNotMatch(page([]), /Apuntarme/);
});

test('a foreign or malformed who never reaches a personal page', () => {
  const ids = PEOPLE.map((p) => p.id);
  assert.equal(whoVerdict(ids, 'person-ana'), 'ok');
  assert.equal(whoVerdict(ids, 'person-otra'), 'foreign');
  assert.equal(whoVerdict(ids, 'x'), 'invalid');
  assert.equal(whoVerdict(ids, '../../etc'), 'invalid');
  assert.equal(whoVerdict(ids, ''), 'invalid');
});

test('after 20 unknown who ids on one link in an hour, the page stops answering', () => {
  assert.equal(missLimited(0), false);
  assert.equal(missLimited(19), false);
  assert.equal(missLimited(20), true);
  assert.equal(missLimited(21), true);
});

test('only a well-formed token reaches the share function', () => {
  const token = 'abcdefghijklmnopqrstuv';
  assert.deepEqual(parseShareRequest(`/${token}`, {}), { token, image: false });
  assert.deepEqual(parseShareRequest(`/p/${token}`, {}), { token, image: false });
  assert.deepEqual(parseShareRequest(`/${token}.png`, {}), { token, image: true });
  assert.deepEqual(parseShareRequest('/', { t: token }), { token, image: false });
  assert.equal(parseShareRequest('/corto', {}), null);
  assert.equal(parseShareRequest('/con espacios', {}), null);
  assert.equal(parseShareRequest('/p/', {}), null);
  assert.equal(parseShareRequest('/a/b', {}), null);
});

test('the probe check answers without a token', () => {
  assert.equal(isProbe('/probe'), true);
  assert.equal(isProbe('/p/probe'), true);
  assert.equal(isProbe('/p/abcdefghijklmnopqrstuv'), false);
});

test('a group with a monthly fee names itself and says who is up to date', () => {
  const html = groupPageHtml({ title: 'Danza', style: '', font: '', kicker: 'El grupo', paidLabel: 'Al corriente', rows: [{ name: 'Ana', amount: 0, paid: true, payUrl: '/p' }] });
  assert.match(html, /El grupo/);
  assert.match(html, /Al corriente/);
  assert.doesNotMatch(html, /La vaquita<\/p>/);
});
