// "Quién falta" of a group with a monthly fee: everyone who owes, from any month, also those dados de baja,
// with a WhatsApp reminder for each one and one for the whole group. Nothing is sent by itself.
import { useState } from 'react';
import type { StageProps } from './screens';
import { whatsappUrl } from './comprobante';
import { codiNumber, groupReminder, owing, voluntaryPlan } from './group';
import { personalLink } from './groupLink';
import { whatsappShareUrl } from './links';
import { money, monthName, pageOf, ready, type Chg } from './model';
import { maskTel } from './reveal';
import { Alert, Avatar, Choice, Status, Title } from './ui';
import { todayMx } from './vaquita';
import { useGroupLink } from './vaquitaScreen';

export function GroupOwing(p: StageProps & { page: number }) {
  const { project, people, charges, accounts, busy, onRequestAll, onView, page } = p;
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const [result, setResult] = useState('');
  const { link: groupLink, failed } = useGroupLink(p);
  const rows = owing(people, charges, todayMx(Date.now()));
  const total = rows.reduce((n, r) => n + r.total, 0);
  const slice = pageOf(rows, page);
  const name = project?.name || 'el grupo';
  const monthly = new Set((project?.plans ?? []).filter((x) => x.kind === 'MONTHLY').map((x) => x.concept));
  // Voluntary cooperation: what is charged is only a suggestion, so nobody is asked for exactly that amount.
  const plans = project?.plans ?? [];
  const voluntary = (c: Chg) => !!voluntaryPlan(plans, c.concept);
  const anyVoluntary = plans.some((x) => x.voluntary);
  const label = (c: Chg) => (monthly.has(c.concept) ? `${c.concept} de ${monthName(c.month).toLowerCase()}` : c.concept);
  // One bank request per person, for the oldest charge they owe. Someone dado de baja is asked one by one.
  const bulk = rows.flatMap(({ person, charges: due }) => {
    const charge = person.status === 'RELEASED' ? undefined : due.find((c) => !voluntary(c) && ready(accounts.find((a) => a.id === c.accountId)));
    return charge ? [{ person, charge, phone: codiNumber(person) }] : [];
  });
  const send = async () => {
    setDone(0);
    const r = await onRequestAll(bulk.map((b) => ({ chargeId: b.charge.id, phone: b.phone })), setDone);
    const missed = bulk.filter((b) => !r.sent.includes(b.charge.id)).map((b) => b.person.name);
    setResult(`${r.sent.length === 1 ? 'Se mandó 1 solicitud' : `Se mandaron ${r.sent.length} solicitudes`}.${missed.length ? ` No salieron: ${missed.join(', ')}.` : ''}${r.limited ? ' Llegaste al tope por hora: intenta al cambiar la hora.' : ''}`);
    setDone(null);
    setAsking(false);
  };
  if (asking) {
    return (
      <section className="stack">
        <Title kicker={name}>¿Pedir el pago a todos?</Title>
        <Alert>El aviso del banco vence en 6 minutos. Avísales antes, para que estén en su app del banco.</Alert>
        {bulk.map((b) => (
          <div key={b.person.id} className="person">
            <span className="person-name">{b.person.name}</span>
            <span className="person-amt">{money(b.charge.amount)}</span>
            <small className="hint">{label(b.charge)}, al {maskTel(b.phone)}</small>
          </div>
        ))}
        <Choice primary label={done === null ? `Sí, pedir ${bulk.length === 1 ? '1 solicitud' : `${bulk.length} solicitudes`}` : `Mandando ${done + 1} de ${bulk.length}…`} disabled={done !== null || busy} onClick={() => { void send(); }} />
        {done === null ? <Choice label="No, volver" onClick={() => setAsking(false)} /> : null}
      </section>
    );
  }
  return (
    <section className="stack">
      <Title kicker={name}>Quién falta</Title>
      <p className="lead">{rows.length ? `${rows.length === 1 ? 'Debe 1 persona' : `Deben ${rows.length} personas`}: ${money(total)} en total${anyVoluntary ? ', contando lo sugerido' : ''}.` : 'Todos están al corriente.'}</p>
      {anyVoluntary && rows.length ? <p className="hint">La cooperación es voluntaria: lo sugerido no es una deuda exacta, cada quien aporta lo que quiera. «Pedir el pago a todos» no incluye esas aportaciones.</p> : null}
      {result ? <p className="note" role="status">{result}</p> : null}
      {bulk.length ? <Choice primary label="Pedir el pago a todos" hint="La solicitud le llega a cada quien a su banco" onClick={() => { setResult(''); setAsking(true); }} /> : null}
      {slice.rows.map(({ person, charges: due, total: amount }) => {
        const out = person.status === 'RELEASED';
        // The public group page no longer lists someone dado de baja, so their message goes without a link.
        const link = out ? '' : personalLink(groupLink, person.id);
        const ready = out || !!groupLink || failed;
        return (
          <div key={person.id} className="person" role="group" aria-label={person.name}>
            <Avatar person={person} />
            <span className="person-name">{person.name}</span>
            <Status kind="due">{due.every(voluntary) ? `Falta su aportación (sugerido ${money(amount)})` : `Debe ${money(amount)}`}</Status>
            <small className="hint">{due.map(label).join(', ')}</small>
            {person.tel !== 'baja' && ready ? <a className="link-btn" href={whatsappUrl(person.tel, groupReminder(person.name, name, money(amount), due.map(label), link, due.every(voluntary)))} target="_blank" rel="noopener noreferrer">Recordar por WhatsApp</a> : null}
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
