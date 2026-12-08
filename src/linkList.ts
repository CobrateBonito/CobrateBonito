// The list behind "Enlaces enviados": pure, so the tests can use it without React.

export type LinkRow = {
  id: string;
  kind?: 'PAY' | 'RECEIPT' | 'GROUP' | null;
  title: string;
  description: string;
  expiresAt: string;
  revokedAt?: string | null;
  createdAt?: string | null;
};

/** The links that still work (not revoked, not expired), newest first. */
export function liveLinks(rows: LinkRow[], now: number): LinkRow[] {
  return rows
    .filter((r) => !r.revokedAt && Date.parse(r.expiresAt) > now)
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
}
