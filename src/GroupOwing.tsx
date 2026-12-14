// "Quién falta" of a group with a monthly fee: everyone who owes, from any month, also those dados de baja,
// with a WhatsApp reminder for each one and one for the whole group. Nothing is sent by itself.
import type { StageProps } from './screens';
import { whatsappUrl } from './comprobante';
import { groupReminder, owing } from './group';
import { personalLink } from './groupLink';
import { whatsappShareUrl } from './links';
import { money, monthName, pageOf, type Chg } from './model';
import { Avatar, Choice, Status, Title } from './ui';
import { todayMx } from './vaquita';
import { useGroupLink } from './vaquitaScreen';

export function GroupOwing(p: StageProps & { page: number }) {
  const { project, people, charges, onView, page } = p;
  const { link: groupLink, failed } = useGroupLink(p);
  const rows = owing(people, charges, todayMx(Date.now()));
  const total = rows.reduce((n, r) => n + r.total, 0);
  const slice = pageOf(rows, page);
  const name = project?.name || 'el grupo';
  const monthly = new Set((project?.plans ?? []).filter((x) => x.kind === 'MONTHLY').map((x) => x.concept));
  const label = (c: Chg) => (monthly.has(c.concept) ? `${c.concept} de ${monthName(c.month).toLowerCase()}` : c.concept);
  return (
    <section className="stack">
      <Title kicker={name}>Quién falta</Title>
      <p className="lead">{rows.length ? `${rows.length === 1 ? 'Debe 1 persona' : `Deben ${rows.length} personas`}: ${money(total)} en total.` : 'Todos están al corriente.'}</p>
      {slice.rows.map(({ person, charges: due, total: amount }) => {
        const out = person.status === 'RELEASED';
        // The public group page no longer lists someone dado de baja, so their message goes without a link.
        const link = out ? '' : personalLink(groupLink, person.id);
        const ready = out || !!groupLink || failed;
        return (
          <div key={person.id} className="person" role="group" aria-label={person.name}>
            <Avatar person={person} />
            <span className="person-name">{person.name}</span>
            <Status kind="due">Debe {money(amount)}</Status>
            <small className="hint">{due.map(label).join(', ')}</small>
            {person.tel !== 'baja' && ready ? <a className="link-btn" href={whatsappUrl(person.tel, groupReminder(person.name, name, money(amount), due.map(label), link))} target="_blank" rel="noopener noreferrer">Recordar por WhatsApp</a> : null}
            <button type="button" className="link-btn" onClick={() => onView({ id: 'person', personId: person.id, page: 0 })}>Ver sus cobros</button>
          </div>
        );
      })}
      {slice.more ? <Choice label={slice.more.label} hint={slice.more.hint} onClick={() => onView({ id: 'owing', page: slice.more!.page })} /> : null}
      {groupLink && rows.some((r) => r.person.status !== 'RELEASED') ? (
        <>
          <a className="choice" href={whatsappShareUrl(`Recordatorio de ${name}: si tienes un pago pendiente, toca tu nombre aquí. ${groupLink}`)} target="_blank" rel="noopener noreferrer">Recordar a todos</a>
          <p className="hint">Es un mensaje para el chat del grupo, sin nombres. La página del enlace sí muestra quién tiene pagos pendientes.</p>
        </>
      ) : null}
    </section>
  );
}
