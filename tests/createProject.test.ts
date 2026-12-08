import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkProjectCreated, createProjectOnce, decideCreateOutcome, newCreateKey,
  type CreateCheck, type CreateStore, type ProjectCreateInput,
} from '../src/createProject.ts';

const input = (id: string): ProjectCreateInput => ({
  id, name: 'Pizzas del viernes', capacity: 6, holdDays: 5, open: true,
  token: 'tok', vaquitaJson: '{}', accountId: 'acc',
});

test('outcome: a confirmed create is created, whatever the check says', () => {
  assert.equal(decideCreateOutcome(true, 'not-found'), 'created');
  assert.equal(decideCreateOutcome(true, 'unknown'), 'created');
});

test('outcome: an unconfirmed create is created only when the check finds it', () => {
  assert.equal(decideCreateOutcome(false, 'found'), 'created');
  assert.equal(decideCreateOutcome(false, 'not-found'), 'failed');
  assert.equal(decideCreateOutcome(false, 'unknown'), 'pending');
});

test('key: every attempt gets its own key', () => {
  const a = newCreateKey();
  const b = newCreateKey();
  assert.match(a, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  assert.notEqual(a, b);
});

test('check: a failed lookup is unknown, not a failure', async () => {
  const store: Pick<CreateStore, 'get'> = { get: async () => { throw new Error('network'); } };
  assert.equal(await checkProjectCreated(store, 'x'), 'unknown');
});

/** A fake backend that records what was asked of it. */
function fakeStore(opts: { creates?: ({ ok: boolean } | Error)[]; gets?: (CreateCheck | Error)[] }) {
  const created: ProjectCreateInput[] = [];
  const lookedUp: string[] = [];
  let exists = false;
  const store: CreateStore = {
    create: async (i) => {
      created.push(i);
      const next = opts.creates?.shift();
      if (next instanceof Error) throw next;
      if (next) { if (next.ok) exists = true; return next; }
      exists = true;
      return { ok: true };
    },
    get: async (id) => {
      lookedUp.push(id);
      const next = opts.gets?.shift();
      if (next instanceof Error) throw next;
      if (next) return next;
      return exists ? 'found' : 'not-found';
    },
  };
  return { store, created, lookedUp };
}

test('create: a first attempt creates once and reports created', async () => {
  const { store, created } = fakeStore({});
  assert.equal(await createProjectOnce(store, input('k1')), 'created');
  assert.equal(created.length, 1);
  assert.equal(created[0].id, 'k1');
});

test('create: a second attempt with the same key does not create another vaquita', async () => {
  const { store, created } = fakeStore({});
  assert.equal(await createProjectOnce(store, input('k1')), 'created');
  assert.equal(await createProjectOnce(store, input('k1')), 'created');
  assert.equal(created.length, 1);
});

test('create: when the create throws but the vaquita landed, it is created, not failed', async () => {
  const { store, created } = fakeStore({ creates: [new Error('timeout')], gets: ['not-found', 'found'] });
  assert.equal(await createProjectOnce(store, input('k2')), 'created');
  assert.equal(created.length, 1);
});

test('create: when the create fails and the check says it is not there, it failed', async () => {
  const { store, created } = fakeStore({ creates: [{ ok: false }], gets: ['not-found', 'not-found'] });
  assert.equal(await createProjectOnce(store, input('k3')), 'failed');
  assert.equal(created.length, 1);
});

test('create: when the create fails and the check cannot answer, it stays pending', async () => {
  const { store, created } = fakeStore({ creates: [new Error('network')], gets: ['not-found', new Error('network')] });
  assert.equal(await createProjectOnce(store, input('k4')), 'pending');
  assert.equal(created.length, 1);
});

test('create: a failed pre-check does not stop the create', async () => {
  const { store, created } = fakeStore({ gets: [new Error('network')] });
  assert.equal(await createProjectOnce(store, input('k5')), 'created');
  assert.equal(created.length, 1);
});
