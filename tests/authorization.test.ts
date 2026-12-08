import test from 'node:test';
import assert from 'node:assert/strict';
import { listAll } from '../src/listAll.ts';

// Suite A/B de autorización (Auth-05 del documento de producto, §13).
//
// What runs here: only what can be checked honestly without a deployed backend — the
// paging + owner-filter pattern the public functions rely on. The handler code itself
// (amplify/functions/*/handler.ts) cannot be imported in node:test: it reads
// `$amplify/env/*` and the Amplify function runtime, which only exist inside a deploy.
// So the rate-limit counters and the per-row owner checks in `pey` are NOT unit-tested
// here; they are covered by the manual cases in docs/PRUEBAS-MANUALES-AUTH.md, with the steps to run them.
// Marking them as passing unit tests would be a lie.

type Row = { id: string; owner?: string | null };

/** A fake paged list: pages of `size`, in order, like AppSync returns them. */
function paged(rows: Row[], size = 2) {
  return async (o: { limit: number; nextToken?: string | null }) => {
    const start = o.nextToken ? Number(o.nextToken) : 0;
    const slice = rows.slice(start, start + size);
    void o.limit; // the caller asks for 500; the fake answers in small pages on purpose
    return { data: slice, nextToken: start + size < rows.length ? String(start + size) : null };
  };
}

test('listAll reads every page, so an owner filter after paging sees all rows', async () => {
  const rows: Row[] = [
    { id: 'a1', owner: 'A' },
    { id: 'b1', owner: 'B' },
    { id: 'a2', owner: 'A' },
    { id: 'b2', owner: 'B' },
    { id: 'a3', owner: 'A' },
  ];
  const all = await listAll(paged(rows));
  assert.equal(all.length, 5);
  assert.deepEqual(all.map((r) => r.id), ['a1', 'b1', 'a2', 'b2', 'a3']);
});

test('filtering by owner after listAll keeps only that owner rows, even when B rows sit between A rows', async () => {
  const rows: Row[] = [
    { id: 'a1', owner: 'A' },
    { id: 'b1', owner: 'B' },
    { id: 'a2', owner: 'A' },
    { id: 'b2', owner: 'B' },
    { id: 'a3', owner: 'A' },
  ];
  const all = await listAll(paged(rows));
  const mine = all.filter((r) => r.owner === 'A');
  assert.deepEqual(mine.map((r) => r.id), ['a1', 'a2', 'a3']);
  // The pattern the public functions use: read everything, then keep only the project owner's rows.
  // If listAll stopped at the first page, rows on later pages would silently disappear.
  const firstPageOnly = rows.slice(0, 2).filter((r) => r.owner === 'A');
  assert.notDeepEqual(firstPageOnly.map((r) => r.id), mine.map((r) => r.id));
});

test('a failed page read throws instead of looking like an empty list', async () => {
  const failing = async () => ({ data: [], errors: [{ message: 'boom' }] });
  await assert.rejects(() => listAll(failing), /boom/);
  // A failed read must never be mistaken for "not found" (which is what a foreign row answers).
});

// Los casos de integración (dos usuarios, backend desplegado) están en docs/PRUEBAS-MANUALES-AUTH.md.
