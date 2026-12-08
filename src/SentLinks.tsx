// "Enlaces enviados": the payment codes, receipts and group pages sent by WhatsApp, each one with a way to kill it
// before it expires (a code sent to the wrong person, a link that was passed around). A revoked link answers like an
// expired one: whoever opens it learns nothing.
import { useEffect, useState } from 'react';
import type { StageProps } from './screens';
import { Alert, Choice, Title } from './ui';
import { liveLinks, type LinkRow } from './linkList.ts';

export type { LinkRow } from './linkList.ts';

const KIND: Record<string, string> = { PAY: 'Código de pago', RECEIPT: 'Comprobante', GROUP: 'Página de la vaquita' };

const day = (iso: string) => new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });

export function Links({ onListLinks, onRevokeLink, onView }: StageProps) {
  const [rows, setRows] = useState<LinkRow[] | null>(null);
  const [error, setError] = useState('');
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    onListLinks()
      .then((r) => { if (alive) setRows(r); })
      .catch(() => { if (alive) { setError('No se pudieron leer tus enlaces. Revisa tu conexión e inténtalo de nuevo.'); setRows([]); } });
    return () => { alive = false; };
  }, [onListLinks]);

  async function revoke(id: string) {
    setBusy(true); setError('');
    const msg = await onRevokeLink(id);
    setBusy(false);
    if (msg) { setError(msg); return; }
    setRows((cur) => (cur ?? []).map((r) => (r.id === id ? { ...r, revokedAt: new Date().toISOString() } : r)));
    setAsking(null);
  }

  const live = rows ? liveLinks(rows, Date.now()).slice(0, 30) : [];
  return (
    <section className="stack">
      <Title kicker="Tu proyecto">Enlaces enviados</Title>
      <p className="lead">Lo que mandaste por WhatsApp. Si algo salió a la persona equivocada, haz que deje de funcionar.</p>
      {error ? <Alert>{error}</Alert> : null}
      {rows === null ? <p className="lead">Un momento…</p> : null}
      {rows && !live.length && !error ? <p className="lead">Todavía no hay enlaces activos.</p> : null}
      {live.map((r) =>
        asking === r.id ? (
          <div key={r.id} className="stack">
            <Alert>Quien tenga este enlace ya no podrá abrirlo; verá que venció. No se puede deshacer.</Alert>
            <Choice danger label={busy ? 'Un momento…' : 'Sí, que deje de funcionar'} onClick={() => { void revoke(r.id); }} />
            <Choice label="No, dejarlo" onClick={() => setAsking(null)} />
          </div>
        ) : (
          <div key={r.id} className="stat">
            <p><strong>{KIND[r.kind ?? ''] ?? 'Enlace'}:</strong> {r.title}</p>
            <p>{r.description} · vence el {day(r.expiresAt)}</p>
            <Choice danger label="Dejar de funcionar" onClick={() => setAsking(r.id)} />
          </div>
        ),
      )}
      <Choice label="Volver" onClick={() => onView({ id: 'more' })} />
    </section>
  );
}
