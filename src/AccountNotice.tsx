// Shown on a project that cannot collect yet because its receiving account is not active.
import { maskedAccount, type Acc, type Proj } from './model';
import { cannotCollect } from './projectAccount';
import { Alert, Choice, IcoBank } from './ui';

export function AccountNotice({ project, accounts, busy, simple, onUse, onAccounts }: {
  project: Proj; accounts: Acc[]; busy: boolean; simple: boolean; onUse: (accountId: string) => void; onAccounts: () => void;
}) {
  if (!cannotCollect(project, accounts)) return null;
  const other = accounts.find((a) => a.codiStatus === 'ACTIVE');
  return (
    <div className="stack account-notice">
      <Alert>Todavía no puedes cobrar: la cuenta que recibe este proyecto no está lista. Puedes ir agregando personas y montos.</Alert>
      {/* Where the money goes is never changed without being asked, and not from the guided view. */}
      {simple ? null : other
        ? <Choice icon={<IcoBank />} label={busy ? 'Un momento…' : `Usar ${maskedAccount(other)}`} hint="Ya está lista: el dinero de este proyecto llegará ahí" onClick={() => { if (!busy) onUse(other.id); }} />
        : <Choice icon={<IcoBank />} label="Ver mi cuenta" hint="Cómo va la revisión" onClick={onAccounts} />}
    </div>
  );
}
