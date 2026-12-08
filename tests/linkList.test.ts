import test from 'node:test';
import assert from 'node:assert/strict';
import { liveLinks, type LinkRow } from '../src/linkList.ts';

const NOW = Date.parse('2026-12-08T12:00:00Z');
const row = (id: string, extra: Partial<LinkRow> = {}): LinkRow => ({ id, kind: 'PAY', title: id, description: '', expiresAt: '2026-12-20T00:00:00Z', createdAt: '2026-12-01T00:00:00Z', ...extra });

test('the list shows only links that still work, newest first', () => {
  const rows = [
    row('old', { createdAt: '2026-12-01T00:00:00Z' }),
    row('new', { createdAt: '2026-12-07T00:00:00Z' }),
    row('revoked', { revokedAt: '2026-12-06T00:00:00Z' }),
    row('expired', { expiresAt: '2026-12-07T00:00:00Z' }),
  ];
  assert.deepEqual(liveLinks(rows, NOW).map((r) => r.id), ['new', 'old']);
});
