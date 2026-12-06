// Organizer screens for a vaquita: the split, the group link, who has paid, and WhatsApp reminders.
import { useEffect, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import type { StageProps } from './screens';
import { canCharge } from './places';
import { whatsappUrl } from './comprobante';
import { whatsappShareUrl } from './links';
import { personalLink } from './groupLink';
import { Character } from './brand';
import { Alert, Choice, Field, IcoBank, Status, Title } from './ui';
import {
  fullEquation, progress, remindAll, remindOne, scheduleLabel, splitTotal, type Cadence, type VaquitaMode,
} from './vaquita';

export function VaquitaForm({ busy, formError, onCreateProject, onView, projects, accounts }: StageProps) {
  const [mode, setMode] = useState<VaquitaMode>('ONCE');
  const [total, setTotal] = useState('1080');
  const [heads, setHeads] = useState('6');
  const [useTotal, setUseTotal] = useState(true);
  const [each, setEach] = useState('180');
  const [cadence, setCadence] = useState<Cadence>('MONTHLY');
  const [periods, setPeriods] = useState('4');
  const [start, setStart] = useState('2026-01-05');
  const n = Number(heads);
  const split = useTotal ? splitTotal(Number(total), n) : null;
  const pays = Number(periods);
  // The same words the public page and the board will show.
  const preview = split?.each
    ? fullEquation({ name: 'x', mode, heads: n, total: Number(total), each: split.each, periods: mode === 'TANDA' && pays >= 2 ? pays : 1 })
    : '';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget as HTMLFormElement).get('name') || '');
    onCreateProject({
      name,
      heads: n,
      mode,
      total: useTotal ? Number(total) : undefined,
      each: useTotal ? undefined : Number(each),
      cadence,
      periods: Number(periods),
      start,
    });
  };

  if (!accounts.length) {
    return (
      <section className="stack">
        <Title kicker="Nueva vaquita">Antes, tu cuenta</Title>
        <p className="lead">Las vaquitas se cobran con CoDi. Agrega la cuenta donde quieres recibir el dinero; Pey la revisa y la activa.</p>
        <Choice primary icon={<IcoBank />} label="Agregar cuenta" hint="Nombre, CLABE y titular" onClick={() => onView({ id: 'add-account' })} />
        {projects.length ? <Choice label="Volver" onClick={() => onView({ id: 'projects' })} /> : null}
      </section>
    );
  }
  const waiting = !accounts.some((a) => a.codiStatus === 'ACTIVE');
  return (
    <section className="stack">
      <Title kicker="Nueva vaquita">¿Cuánto y entre cuántos?</Title>
      {waiting ? <p className="note" role="status"><span>Tu cuenta todavía no está activa en Pey. Puedes crear la vaquita, pero nadie podrá pagar hasta que la active.</span></p> : null}
      <form className="stack" onSubmit={submit}>
        {formError ? <p className="alert" role="alert">{formError}</p> : null}
        <Field label="Nombre"><input name="name" required placeholder="Pizzas del viernes" autoComplete="off" /></Field>
        <label className="check"><input type="checkbox" checked={useTotal} onChange={(ev) => setUseTotal(ev.target.checked)} /><span>Tengo el total y el número de personas</span></label>
        {useTotal ? (
          <Field label="Total"><input inputMode="decimal" value={total} onChange={(ev) => setTotal(ev.target.value)} /></Field>
        ) : (
          <Field label={mode === 'TANDA' ? 'Cuánto paga cada persona en cada pago' : 'Cuánto paga cada persona'}><input inputMode="decimal" value={each} onChange={(ev) => setEach(ev.target.value)} /></Field>
        )}
        <Field label="Número de personas"><input inputMode="numeric" value={heads} onChange={(ev) => setHeads(ev.target.value)} /></Field>
        {preview ? <p className="eq">{preview}</p> : null}
        <div className="dock-row">
          <button type="button" className={mode === 'ONCE' ? 'choice primary' : 'choice'} onClick={() => setMode('ONCE')}>Un pago</button>
          <button type="button" className={mode === 'TANDA' ? 'choice primary' : 'choice'} onClick={() => setMode('TANDA')}>Tanda</button>
        </div>
        {mode === 'TANDA' ? (
          <>
            <Field label="Cada cuánto">
              <select value={cadence} onChange={(ev) => setCadence(ev.target.value as Cadence)}>
                <option value="WEEKLY">Cada semana</option>
                <option value="BIWEEKLY">Cada dos semanas</option>
                <option value="MONTHLY">Cada mes</option>
              </select>
            </Field>
            <Field label="Cuántos pagos"><input inputMode="numeric" value={periods} onChange={(ev) => setPeriods(ev.target.value)} /></Field>
            <Field label="Primer día"><input type="date" value={start} onChange={(ev) => setStart(ev.target.value)} /></Field>
          </>
        ) : null}
        <Choice primary type="submit" label={busy ? 'Un momento…' : 'Crear la vaquita'} />
      </form>
      {projects.length ? <Choice label="Volver" onClick={() => onView({ id: 'projects' })} /> : null}
    </section>
  );
}

/** The group link, asked for as soon as the screen opens so that sharing it is one tap. */
export function useGroupLink({ project, onGroupLink }: StageProps) {
  const [state, setState] = useState<{ link: string; failed: boolean }>({ link: '', failed: false });
  useEffect(() => {
    if (!project?.id) return;
    let alive = true;
    setState({ link: '', failed: false });
    onGroupLink().then(
      (link) => { if (alive) setState({ link, failed: false }); },
      () => { if (alive) setState({ link: '', failed: true }); },
    );
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.id]);
  return state;
}

function LinkState({ link, failed }: { link: string; failed: boolean }) {
  if (failed) return <Alert>No se pudo preparar el enlace. Sal de esta pantalla y vuelve a entrar.</Alert>;
  return link ? null : <p className="lead" role="status">Preparando el enlace…</p>;
}

export function VaquitaBoard(p: StageProps) {
  const { project, people, charges, onView } = p;
  const { link: groupLink, failed } = useGroupLink(p);
  const v = project?.vaquita;
  const enrolled = people.filter((p) => canCharge(p) && (p.status == null || p.status === 'ENROLLED' || p.status === 'PENDING'));
  const mine = charges.filter((c) => !v || c.concept === v.name || c.projectId === project?.id);
  const tracked = v ? charges.filter((c) => c.concept === v.name) : mine;
  const prog = progress(enrolled.map((p) => p.id), tracked.length ? tracked : mine);
  const owing = enrolled.flatMap((p) => {
    const rows = (tracked.length ? tracked : mine).filter((c) => c.personId === p.id && c.status !== 'PAID');
    const amount = rows.reduce((n, c) => n + c.amount, 0);
    return amount > 0 ? [{ person: p, amount }] : [];
  });
  const allText = remindAll(v?.name || project?.name || 'la vaquita', owing.map((o) => ({ name: o.person.name, amount: o.amount })), groupLink);

  return (
    <section className="stack">
      <Character name={enrolled.length === 0 ? 'endeudado' : owing.length === 0 ? 'millonario' : 'cobrador'} />
      <Title kicker="La vaquita">{v?.name || project?.name || 'Vaquita'}</Title>
      {v ? <p className="lead">{scheduleLabel(v)}{fullEquation(v) ? `. ${fullEquation(v)}` : ''}</p> : <p className="lead">Aquí se ve quién ya pagó.</p>}
      <div className="meter" aria-hidden="true"><span style={{ width: `${Math.round(prog.ratio * 100)}%` }} /></div>
      <p className="progress-line"><strong>{prog.money}</strong><span>{prog.count}</span></p>
      {[...enrolled].sort((a, b) => {
        const open = (id: string) => (tracked.length ? tracked : mine).some((c) => c.personId === id && c.status !== 'PAID') ? 0 : 1;
        return open(a.id) - open(b.id);
      }).map((p) => {
        const rows = (tracked.length ? tracked : mine).filter((c) => c.personId === p.id);
        const paid = rows.length > 0 && rows.every((c) => c.status === 'PAID');
        const due = rows.filter((c) => c.status !== 'PAID').reduce((n, c) => n + c.amount, 0);
        // Their own link opens their payment notice directly.
        const text = remindOne(v?.name || project?.name || 'la vaquita', due || v?.each || 0, personalLink(groupLink, p.id));
        return (
          <div key={p.id} className="person">
            <span className="person-name">{p.name}</span>
            <Status kind={paid ? 'paid' : 'wait'}>{paid ? 'Pagado' : 'Pendiente'}</Status>
            {paid || !groupLink ? null : <a className="link-btn" href={whatsappUrl(p.tel, text)}>Recordar por WhatsApp</a>}
          </div>
        );
      })}
      <LinkState link={groupLink} failed={failed} />
      {groupLink ? (
        <>
          <a className="choice primary" href={whatsappShareUrl(`Paga tu parte de ${v?.name || 'la vaquita'}: toca tu nombre. ${groupLink}`)}>Pegar en el grupo</a>
          <Choice label="Mostrar QR" hint="El QR de esta página, no el del banco" onClick={() => onView({ id: 'group' })} />
          <a className="choice" href={whatsappShareUrl(allText)}>Recordar a todos</a>
        </>
      ) : null}
      <Choice label="Enlace para unirse" hint="Quien entre queda anotado, sin aprobación" onClick={() => onView({ id: 'reg-qr' })} />
    </section>
  );
}

export function GroupQr(p: StageProps) {
  const { project, people, charges } = p;
  const { link, failed } = useGroupLink(p);
  const [img, setImg] = useState('');
  useEffect(() => {
    if (!link) return;
    void QRCode.toDataURL(link, { margin: 1, width: 280 }).then(setImg);
  }, [link]);
  const v = project?.vaquita;
  const enrolled = people.filter((p) => canCharge(p));
  const tracked = charges.filter((c) => !v || c.concept === v.name);
  return (
    <section className="stack">
      <Title kicker="Para el grupo">{v?.name || project?.name || 'La vaquita'}</Title>
      <p className="lead">Este código abre la lista. No es un código de CoDi y no muestra ninguna cuenta.</p>
      <LinkState link={link} failed={failed} />
      {img ? <img className="shot qr" alt="Código para abrir la vaquita" src={img} /> : null}
      {enrolled.map((p) => {
        const rows = tracked.filter((c) => c.personId === p.id);
        const paid = rows.length > 0 && rows.every((c) => c.status === 'PAID');
        return (
          <div key={p.id} className="person">
            <span className="person-name">{p.name}</span>
            <Status kind={paid ? 'paid' : 'wait'}>{paid ? 'Pagado' : 'Pendiente'}</Status>
          </div>
        );
      })}
      {link ? <a className="choice primary" href={whatsappShareUrl(`Mira quién falta en ${v?.name || 'la vaquita'}. ${link}`)}>Pegar en el grupo</a> : null}
    </section>
  );
}
