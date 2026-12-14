// Organizer screens for a vaquita: the split, the group link, who has paid, and WhatsApp reminders.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import type { StageProps } from './screens';
import { canCharge } from './places';
import { whatsappUrl } from './comprobante';
import { signupLink, whatsappShareUrl } from './links';
import { personalLink } from './groupLink';
import { Character } from './brand';
import { GroupForm } from './GroupForm';
import { Alert, Choice, Field, IcoBank, IcoClock, IcoPeople, Status, Title } from './ui';
import { accountWords, maskedAccount, parseAmount } from './model';
import { waitWords } from './accountCheck';
import { Steps } from './pickers';
import {
  buildVaquita, formReady, MAX_HEADS, fullEquation, pesos, personShare, plannedTotal, progress, remindAll, remindOne, scheduleLabel, signupState, splitTotal, timeLeft, todayMx, whenLabel, type Cadence, type VaquitaFormInput, type VaquitaMode,
} from './vaquita';

const HOURS: { v: number; label: string }[] = [
  { v: 1, label: '1 hora' }, { v: 3, label: '3 horas' }, { v: 6, label: '6 horas' }, { v: 12, label: '12 horas' },
  { v: 24, label: '1 día' }, { v: 48, label: '2 días' }, { v: 72, label: '3 días' }, { v: 168, label: '1 semana' },
];

/** First payment of a tanda: a week from today, so the form never offers a date in the past. */
const inAWeek = () => {
  const d = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** The three steps of creating a vaquita: the account that receives the money, the details, and the people with the review. */
const STEP_LABELS = ['Cuenta receptora', 'Detalles', 'Personas + revisión'];

export function VaquitaForm({ busy, formError, onCreateProject, onCreateGroup, onView, onRefresh, projects, accounts, createPending, onCheckCreate }: StageProps) {
  // Which way to build it: open a signup (link + QR, closes at a time limit) or type the amount and the people.
  const [kind, setKind] = useState<'choose' | 'open' | 'fixed' | 'group'>('choose');
  const [mode, setMode] = useState<VaquitaMode>('ONCE');
  // Controlled, so the name survives a change of modality (it used to be read from the form on submit).
  const [name, setName] = useState('');
  const [total, setTotal] = useState('');
  const [heads, setHeads] = useState('');
  const [byTotal, setByTotal] = useState(true);
  const [each, setEach] = useState('');
  const [hours, setHours] = useState('24');
  const [cadence, setCadence] = useState<Cadence>('MONTHLY');
  const [periods, setPeriods] = useState('4');
  const [start, setStart] = useState(inAWeek);
  // The review card, not the form: the data stays in the fields above, so "Editar" gives it back intact.
  const [phase, setPhase] = useState<'details' | 'review'>('details');
  const [showAccount, setShowAccount] = useState(false);
  const today = todayMx(Date.now());
  const activeAccount = accounts.find((a) => a.codiStatus === 'ACTIVE');
  const n = Number(heads);
  const totalNum = parseAmount(total);
  const eachNum = parseAmount(each);
  const pays = Number(periods);
  const input: VaquitaFormInput = { kind: kind === 'open' ? 'open' : 'fixed', name, total, each, byTotal, heads, mode, cadence, periods, start, hours };
  // A signup link with a fee per person instead of a total to split.
  const openFee = kind === 'open' && !byTotal;
  const ready = formReady(input, today);
  const split = kind === 'fixed' && byTotal ? splitTotal(totalNum, n) : null;
  // The same words the public page and the board will show.
  const preview = split?.each
    ? fullEquation({ name: 'x', mode, heads: n, total: totalNum, each: split.each, periods: mode === 'TANDA' && pays >= 2 ? pays : 1 })
    : '';

  // The same input the old submit sent, now built from the state so the review card can check it first.
  const createInput = (): Parameters<typeof onCreateProject>[0] => {
    if (kind === 'open') {
      return { name: name.trim(), heads: 0, mode, total: byTotal ? totalNum : undefined, each: byTotal ? undefined : eachNum, signupHours: Number(hours), cadence, periods: pays, start };
    }
    return {
      name: name.trim(),
      heads: n,
      mode,
      total: byTotal ? totalNum : undefined,
      each: byTotal ? undefined : eachNum,
      cadence,
      periods: pays,
      start,
    };
  };
  // The form only goes to the review card; only "Crear vaquita" there creates anything.
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready.ok || busy) return;
    setPhase('review');
  };
  const create = () => {
    if (activeAccount && !busy && !createPending) onCreateProject(createInput());
  };
  // A completed step goes back without losing what was typed: step 1 shows the receiving account here,
  // step 2 goes back to the form.
  const stepBack = (step: number) => {
    if (step === 1) { if (phase === 'review') setPhase('details'); setShowAccount((v) => !v); return; }
    if (step === 2) setPhase('details');
  };
  const accountBlock = activeAccount && showAccount ? (
    <div className="stat">
      <p><strong>Cuenta receptora:</strong> {maskedAccount(activeAccount)}</p>
      <p className="hint">Ahí llegará el dinero de esta vaquita.</p>
    </div>
  ) : null;

  // 1. The account that receives the money has to exist and be active in Pey before anyone is asked to pay.
  if (!accounts.length) {
    return (
      <section className="stack">
        <Steps n={1} total={3} labels={STEP_LABELS} />
        <Title kicker="Nueva vaquita">Antes, tu cuenta</Title>
        <p className="lead">Las vaquitas se cobran con CoDi. Agrega la cuenta donde quieres recibir el dinero; Pey la revisa y la activa.</p>
        <Choice primary icon={<IcoBank />} label="Agregar cuenta" hint="Nombre, CLABE y titular" onClick={() => onView({ id: 'add-account' })} />
        {projects.length ? <Choice label="Volver" onClick={() => onView({ id: 'projects' })} /> : null}
      </section>
    );
  }
  if (!accounts.some((a) => a.codiStatus === 'ACTIVE')) {
    const pending = accounts.find((a) => a.peyId) ?? accounts[0];
    return (
      <section className="stack">
        <Steps n={1} total={3} labels={STEP_LABELS} />
        <Title kicker="Nueva vaquita">Tu cuenta aún no está lista</Title>
        <p className="lead">Pey la está revisando; casi siempre tarda unos minutos y esta pantalla se actualiza sola.</p>
        {pending.peyId && pending.codiStatus !== 'ERROR' ? <Alert>{waitWords(pending.registeredAt, Date.now())}</Alert> : null}
        {accounts.map((a) => (
          <button key={a.id} type="button" className="person" onClick={() => onView({ id: 'account', accountId: a.id })}>
            <span className="person-name">{a.alias} ••••{a.clabe.slice(-4)}</span>
            <Status kind={accountWords(a).kind}>{accountWords(a).text}</Status>
          </button>
        ))}
        {pending.peyId
          ? <Choice primary icon={<IcoClock />} label={busy ? 'Un momento…' : 'Revisar si ya está lista'} onClick={() => onRefresh(pending.id)} />
          : <Choice primary icon={<IcoBank />} label="Ver mi cuenta" hint="Ahí la registras para cobrar" onClick={() => onView({ id: 'account', accountId: pending.id })} />}
        {projects.length ? <Choice label="Volver" onClick={() => onView({ id: 'projects' })} /> : null}
      </section>
    );
  }

  // 2. How to build it.
  if (kind === 'choose') {
    return (
      <section className="stack">
        <Steps n={2} total={3} labels={STEP_LABELS} onStep={stepBack} />
        {accountBlock}
        <Title kicker="Nueva vaquita">¿Cómo la armamos?</Title>
        <Choice primary mark="🔗" label="Que se apunten con un link" hint="Hago un QR y un enlace. Repartes un total o pones una cuota por persona entre quienes se apunten a tiempo." onClick={() => setKind('open')} />
        <p className="hint">Si todavía no sabes quiénes participarán, elige la primera opción.</p>
        <Choice mark="✍️" label="Ya tengo los datos" hint="Escribo el monto y cuántas personas son." onClick={() => setKind('fixed')} />
        <Choice mark="🗓️" label="Grupo con cuota mensual" hint="Un taller o ciclo: se apuntan cuando quieran y pagan cada mes." onClick={() => setKind('group')} />
        {projects.length ? <Choice label="Volver" onClick={() => onView({ id: 'projects' })} /> : null}
      </section>
    );
  }

  if (kind === 'group') {
    return <GroupForm busy={busy} formError={formError} account={activeAccount ? maskedAccount(activeAccount) : ''} onCreate={onCreateGroup} onBack={() => setKind('choose')} />;
  }

  const payments = (
    <>
      <div className="dock-row" role="group" aria-label="Cómo se paga">
        <button type="button" className={mode === 'ONCE' ? 'choice primary' : 'choice'} aria-pressed={mode === 'ONCE'} onClick={() => setMode('ONCE')}>Un pago</button>
        <button type="button" className={mode === 'TANDA' ? 'choice primary' : 'choice'} aria-pressed={mode === 'TANDA'} onClick={() => setMode('TANDA')}>Tanda</button>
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
          <Field label="Primer día de pago"><input type="date" value={start} min={today} onChange={(ev) => setStart(ev.target.value)} /></Field>
        </>
      ) : null}
    </>
  );
  const back = <Choice label="Cambiar la forma de armarla" onClick={() => setKind('choose')} />;

  // 3. The review card: what will be created, with the receiving account masked. Nothing is created
  // until "Crear vaquita" is tapped; "Editar" goes back to the form with the data intact.
  if (phase === 'review') {
    const built = kind === 'fixed'
      ? buildVaquita({ name: name.trim(), heads: n, mode, total: byTotal ? totalNum : undefined, each: byTotal ? undefined : eachNum, cadence, periods: pays, start }, today)
      : null;
    const v = built && built.ok ? built.vaquita : null;
    const firstShare = v ? personShare(v, 0) : 0;
    const lastShare = v ? personShare(v, v.heads - 1) : 0;
    const cadenceLabel = cadence === 'WEEKLY' ? 'cada semana' : cadence === 'BIWEEKLY' ? 'cada dos semanas' : 'cada mes';
    const hourLabel = HOURS.find((h) => String(h.v) === hours)?.label ?? '';
    return (
      <section className="stack">
        <Steps n={3} total={3} labels={STEP_LABELS} onStep={stepBack} />
        <Title kicker="Nueva vaquita">Revisa tu vaquita</Title>
        <p className="lead">Esta información se usará para crear el cobro y compartir el enlace.</p>
        {formError ? <Alert>{formError}</Alert> : null}
        {kind === 'fixed' && !v ? (
          <Alert>Algo cambió en los datos. Vuelve al formulario y revísalos.</Alert>
        ) : (
          <div className="stat" role="status">
            <p><strong>Nombre:</strong> {name.trim()}</p>
            {openFee ? (
              <>
                <p><strong>Personas:</strong> Todos los que se apunten (máximo {MAX_HEADS})</p>
                <p><strong>Aportación por persona:</strong> {mode === 'ONCE' ? pesos(eachNum) : `${pesos(eachNum)} en cada pago`}</p>
                <p><strong>Monto total esperado:</strong> Dependerá de cuántos se apunten cuando se cierre la inscripción.</p>
                <p><strong>Tiempo para apuntarse:</strong> {hourLabel}</p>
              </>
            ) : kind === 'open' ? (
              <>
                <p><strong>Total a repartir:</strong> {pesos(totalNum)}</p>
                <p><strong>Tiempo para apuntarse:</strong> {hourLabel}</p>
                <p><strong>Aportación por persona:</strong> Se reparte entre quienes se apunten.</p>
              </>
            ) : v ? (
              <>
                <p><strong>Total a juntar:</strong> {pesos(plannedTotal(v).total)}</p>
                <p><strong>Personas:</strong> {v.heads}</p>
                <p><strong>Aportación por persona:</strong> {mode === 'ONCE' ? pesos(v.each) : `${pesos(v.each)} en cada pago`}</p>
              </>
            ) : null}
            <p><strong>Modalidad:</strong> {kind === 'open'
              ? (mode === 'ONCE' ? 'Un pago' : `Tanda · ${pays} pagos, ${cadenceLabel}`)
              : v ? (mode === 'ONCE' ? 'Un pago' : `Tanda · ${scheduleLabel(v)}`) : ''}</p>
            <p><strong>Cuenta receptora:</strong> {activeAccount ? maskedAccount(activeAccount) : 'Sin cuenta activa'}</p>
          </div>
        )}
        {v && lastShare !== firstShare ? <p className="hint">La última persona aporta {pesos(lastShare)} en total y las demás {pesos(firstShare)}, para que todo sume exacto.</p> : null}
        {!activeAccount ? <Alert>No hay una cuenta activa para recibir el dinero, así que esta vaquita no se puede crear todavía.</Alert> : null}
        {createPending ? (
          <>
            <Alert>No pudimos confirmar si la vaquita se creó. No se creó otra: revisa antes de intentarlo de nuevo.</Alert>
            <Choice primary label={busy ? 'Un momento…' : 'Revisar si se creó'} onClick={() => onCheckCreate?.()} />
          </>
        ) : null}
        <Choice primary label={busy ? 'Un momento…' : 'Crear vaquita'} disabled={!activeAccount || busy || (kind === 'fixed' && !v) || createPending} onClick={create} />
        <Choice label="Editar" hint="Vuelve al formulario con los datos intactos" onClick={() => setPhase('details')} />
        <Choice label="Cancelar" hint="Vuelve a elegir cómo armarla, sin borrar lo escrito" onClick={() => { setKind('choose'); setPhase('details'); }} />
      </section>
    );
  }

  if (kind === 'open') {
    return (
      <section className="stack">
        <Steps n={2} total={3} labels={STEP_LABELS} onStep={stepBack} />
        {accountBlock}
        <Title kicker="Nueva vaquita">Se apuntan con un link</Title>
        <p className="lead">{byTotal
          ? 'Pones el total y cuánto tiempo hay para apuntarse. Al terminar, el total se divide entre quienes se apuntaron y a cada quien le llega su cobro.'
          : `Pones la cuota y cuánto tiempo hay para apuntarse (máximo ${MAX_HEADS} personas). Al terminar, a cada quien le llega su cobro, y el total depende de cuántos se apuntaron.`}</p>
        <form className="stack" onSubmit={submit}>
          {formError ? <Alert>{formError}</Alert> : null}
          <Field label="Nombre"><input value={name} onChange={(ev) => setName(ev.target.value)} required placeholder="Ej.: Pizzas del viernes" autoComplete="off" /></Field>
          <div className="dock-row" role="group" aria-label="Cómo se reparte el monto">
            <button type="button" className={byTotal ? 'choice primary' : 'choice'} aria-pressed={byTotal} onClick={() => setByTotal(true)}>Total a repartir</button>
            <button type="button" className={byTotal ? 'choice' : 'choice primary'} aria-pressed={!byTotal} onClick={() => setByTotal(false)}>Cuota por persona</button>
          </div>
          {byTotal ? (
            <Field label="Total a repartir"><input inputMode="decimal" value={total} onChange={(ev) => setTotal(ev.target.value)} placeholder="Ej.: 1080" /></Field>
          ) : (
            <Field label={mode === 'TANDA' ? 'Cuánto paga cada persona en cada pago' : 'Cuánto paga cada persona'}><input inputMode="decimal" value={each} onChange={(ev) => setEach(ev.target.value)} placeholder="Ej.: 180" /></Field>
          )}
          <Field label="Tiempo para apuntarse">
            <select value={hours} onChange={(ev) => setHours(ev.target.value)}>
              {HOURS.map((h) => <option key={h.v} value={h.v}>{h.label}</option>)}
            </select>
          </Field>
          {payments}
          {!ready.ok ? <p className="hint">Te falta: {ready.missing.join(', ')}.</p> : null}
          <Choice primary type="submit" label={busy ? 'Un momento…' : 'Revisar la vaquita'} disabled={!ready.ok || busy} />
        </form>
        {back}
      </section>
    );
  }

  return (
    <section className="stack">
      <Steps n={2} total={3} labels={STEP_LABELS} onStep={stepBack} />
      {accountBlock}
      <Title kicker="Nueva vaquita">Ya tengo los datos</Title>
      <form className="stack" onSubmit={submit}>
        {formError ? <Alert>{formError}</Alert> : null}
        <Field label="Nombre"><input value={name} onChange={(ev) => setName(ev.target.value)} required placeholder="Ej.: Pizzas del viernes" autoComplete="off" /></Field>
        <div className="dock-row" role="group" aria-label="Cómo se reparte el monto">
          <button type="button" className={byTotal ? 'choice primary' : 'choice'} aria-pressed={byTotal} onClick={() => setByTotal(true)}>Dividir un total</button>
          <button type="button" className={byTotal ? 'choice' : 'choice primary'} aria-pressed={!byTotal} onClick={() => setByTotal(false)}>Cuota por persona</button>
        </div>
        {byTotal ? (
          <Field label="Total"><input inputMode="decimal" value={total} onChange={(ev) => setTotal(ev.target.value)} placeholder="Ej.: 1080" /></Field>
        ) : (
          <Field label={mode === 'TANDA' ? 'Cuánto paga cada persona en cada pago' : 'Cuánto paga cada persona'}><input inputMode="decimal" value={each} onChange={(ev) => setEach(ev.target.value)} placeholder="Ej.: 180" /></Field>
        )}
        <Field label="Número de personas"><input inputMode="numeric" value={heads} onChange={(ev) => setHeads(ev.target.value)} placeholder="Ej.: 6" /></Field>
        {preview ? <p className="eq">{preview}</p> : null}
        {payments}
        {!ready.ok ? <p className="hint">Te falta: {ready.missing.join(', ')}.</p> : null}
        <Choice primary type="submit" label={busy ? 'Un momento…' : 'Revisar la vaquita'} disabled={!ready.ok || busy} />
      </form>
      {back}
    </section>
  );
}

/** The organizer adds themselves to their own vaquita. Optional: someone who only collects does not need this. */
export function JoinSelf({ busy, formError, onAddPerson, onView }: StageProps) {
  const saved = (() => {
    try { return JSON.parse(localStorage.getItem('cobrate:me') ?? '{}') as { name?: string; tel?: string }; } catch { return {}; }
  })();
  const [name, setName] = useState(saved.name ?? '');
  const [tel, setTel] = useState(saved.tel ?? '');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const digits = tel.replace(/\D/g, '');
    try { localStorage.setItem('cobrate:me', JSON.stringify({ name: name.trim(), tel: digits })); } catch { /* private mode: nothing to remember */ }
    onAddPerson({ name, tel: digits, emblem: '', photo: '', helpers: [], sendTo: '', consentShared: false, self: true });
  };
  return (
    <section className="stack">
      <Title kicker="La vaquita">Sumarme</Title>
      <p className="lead">Si tú también aportas, tu parte cuenta en el reparto. Cuando pongas tu parte, márcala como pagada aquí. No se cobra por CoDi, porque el dinero ya es tuyo.</p>
      <p className="hint">Si solo juntas el dinero y no aportas, no hace falta que te sumes.</p>
      <form className="stack" onSubmit={submit}>
        {formError ? <Alert>{formError}</Alert> : null}
        <Field label="Tu nombre"><input value={name} onChange={(ev) => setName(ev.target.value)} autoComplete="name" required /></Field>
        <Field label="Tu WhatsApp (10 números)"><input value={tel} onChange={(ev) => setTel(ev.target.value)} inputMode="numeric" autoComplete="tel" required /></Field>
        <Choice primary type="submit" label={busy ? 'Un momento…' : 'Sumarme a la vaquita'} />
      </form>
      <Choice label="Volver" onClick={() => onView({ id: 'vaquita' })} />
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
  const p0 = p;
  const { link: groupLink, failed } = useGroupLink(p);
  const v = project?.vaquita;
  const enrolled = people.filter((p) => canCharge(p) && (p.status == null || p.status === 'ENROLLED' || p.status === 'PENDING'));
  const mine = charges.filter((c) => !v || c.concept === v.name || c.projectId === project?.id);
  const tracked = v ? charges.filter((c) => c.concept === v.name) : mine;
  const prog = progress(enrolled.map((p) => p.id), tracked.length ? tracked : mine, v && v.heads > 0 ? plannedTotal(v) : undefined);
  const owing = enrolled.flatMap((p) => {
    const rows = (tracked.length ? tracked : mine).filter((c) => c.personId === p.id && c.status !== 'PAID');
    const amount = rows.reduce((n, c) => n + c.amount, 0);
    return amount > 0 ? [{ person: p, amount }] : [];
  });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const state = signupState(v, now);
  const joinLink = project ? signupLink(project.token) : '';
  const [joinQr, setJoinQr] = useState('');
  const [sure, setSure] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (state !== 'open' || !joinLink) return;
    let alive = true;
    QRCode.toDataURL(joinLink, { width: 640, margin: 2, errorCorrectionLevel: 'M' }).then((u) => { if (alive) setJoinQr(u); }).catch(() => undefined);
    return () => { alive = false; };
  }, [state, joinLink]);
  // The time is up: whoever has the board open closes the list (the schedule does it too, within a few minutes).
  const closeSignup = p.onCloseSignup;
  // Without an account to receive the money the list cannot be split: say so and offer the way out, instead of failing silently.
  const noAccount = !project?.accountId && !p.accounts.some((a) => a.codiStatus === 'ACTIVE');
  // Once per visit: the function changes on every render, and a close that fails must not be retried in a loop.
  const tried = useRef(false);
  useEffect(() => {
    if (state === 'due' && !noAccount && !tried.current) { tried.current = true; closeSignup(false); }
  }, [state, noAccount, closeSignup]);
  const allText = remindAll(v?.name || project?.name || 'la vaquita', owing.map((o) => ({ name: o.person.name, amount: o.amount })), groupLink);

  if (v && (state === 'open' || state === 'due')) {
    const total = v.total ?? 0;
    // No total: a fee per person, so what grows with each signup is the total.
    const fee = v.total ? 0 : v.each;
    const guess = enrolled.length ? splitTotal(total, enrolled.length).each : 0;
    const soFar = fee * (v.mode === 'ONCE' ? 1 : (v.periods ?? 1)) * enrolled.length;
    const running = fee
      ? (enrolled.length ? `Van ${pesos(soFar)} en total` : 'Todavía nadie')
      : (guess ? `Hoy tocaría ${pesos(guess)} a cada quien` : 'Todavía nadie');
    const copy = () => { void navigator.clipboard.writeText(joinLink).then(() => setCopied(true)).catch(() => undefined); };
    return (
      <section className="stack">
        <Character name="cobrador" />
        <Title kicker={state === 'open' ? 'Inscripción abierta' : fee ? 'Creando cobros' : 'Repartiendo'}>{v.name}</Title>
        <p className="lead">{fee ? `${scheduleLabel(v)}. El total depende de cuántos se apunten.` : `Total a repartir: ${pesos(total)}. Se divide entre quienes se apunten.`}</p>
        {state === 'open' ? (
          <div className="stat" role="status">
            <p><strong>Cierra en:</strong></p>
            <p className="amount">{timeLeft(v.signupUntil ?? '', now)}</p>
            <p className="hint">{whenLabel(v.signupUntil ?? '')}</p>
          </div>
        ) : noAccount ? null : (
          <p className="note" role="status"><span>La lista ya cerró. Estamos creando los cobros; en un momento aparece aquí.</span></p>
        )}
        {noAccount ? (
          <>
            <Alert>Esta vaquita no tiene una cuenta activa que reciba el dinero, así que todavía no se pueden crear los cobros. Agrega o activa una cuenta y se crearán.</Alert>
            <Choice primary icon={<IcoBank />} label="Ver mis cuentas" hint="Agregar o revisar la cuenta que recibe" onClick={() => onView({ id: 'accounts', page: 0 })} />
          </>
        ) : null}
        <p className="progress-line"><strong>Se apuntaron: {enrolled.length}</strong><span>{running}</span></p>
        {enrolled.map((x) => (
          <div key={x.id} className="person">
            <span className="person-name">{x.name}{x.self ? ' (tú)' : ''}</span>
            <Status kind="wait">Apuntado</Status>
          </div>
        ))}
        {state === 'open' ? (
          <>
            {joinQr ? <img className="shot" alt="Código QR para apuntarse a la vaquita" src={joinQr} /> : null}
            <div className="linkbox"><p><strong>O manda este enlace:</strong></p><p className="link-text">{joinLink}</p></div>
            <a className="choice primary" href={whatsappShareUrl(`Apúntate a ${v.name} antes del ${whenLabel(v.signupUntil ?? '')}: ${joinLink}`)} target="_blank" rel="noopener noreferrer">Mandar el enlace por WhatsApp</a>
            <Choice label={copied ? 'Enlace copiado' : 'Copiar el enlace'} onClick={copy} />
            {people.some((x) => x.self) ? null : <Choice label="Sumarme a la vaquita" hint="Si tú también aportas" onClick={() => onView({ id: 'join-self' })} />}
            {sure ? (
              <div className="stack">
                <Alert>{!enrolled.length ? 'Todavía nadie se apuntó. Si cierras ahora, la vaquita queda vacía.'
                  : fee ? `Se dejará de aceptar gente y se cobrará la cuota a ${enrolled.length === 1 ? 'la única persona que ya se apuntó' : `las ${enrolled.length} personas que ya se apuntaron`}.`
                  : enrolled.length === 1 ? 'Se dejará de aceptar gente y el total se cobrará a la única persona que ya se apuntó.' : `Se dejará de aceptar gente y el total se dividirá entre las ${enrolled.length} personas que ya se apuntaron.`}</Alert>
                <Choice danger label={p.busy ? 'Un momento…' : fee ? 'Sí, cerrar y cobrar' : 'Sí, cerrar y repartir'} onClick={() => { setSure(false); closeSignup(true); }} />
                <Choice label="No, seguir esperando" onClick={() => setSure(false)} />
              </div>
            ) : <Choice label="Cerrar la inscripción ahora" hint={fee ? 'Cobra a quienes ya se apuntaron' : 'Reparte entre quienes ya se apuntaron'} onClick={() => setSure(true)} />}
          </>
        ) : null}
      </section>
    );
  }
  if (v && v.signupUntil && v.heads < 1) {
    return (
      <section className="stack">
        <Character name="endeudado" />
        <Title kicker="Inscripción cerrada">{v.name}</Title>
        <p className="lead">Nadie se apuntó a tiempo, así que no se cobró nada.</p>
        <Choice primary label="Crear otra vaquita" onClick={() => onView({ id: 'new-project' })} />
      </section>
    );
  }
  return (
    <section className="stack">
      <Character name={enrolled.length === 0 ? 'endeudado' : owing.length === 0 ? 'millonario' : 'cobrador'} />
      <Title kicker="La vaquita">{v?.name || project?.name || 'Vaquita'}</Title>
      {v ? <p className="lead">{scheduleLabel(v)}{fullEquation(v) ? `. ${fullEquation(v)}` : ''}</p> : <p className="lead">Aquí se ve quién ya pagó.</p>}
      {prog.heads === 0 && prog.total === 0 ? <p className="lead">Todavía no se suma nadie. Comparte el enlace para empezar.</p> : (
        <>
          <div className="meter" aria-hidden="true"><span style={{ width: `${Math.round(prog.ratio * 100)}%` }} /></div>
          <p className="progress-line"><strong>{prog.money}</strong><span>{prog.count}</span></p>
        </>
      )}
      {enrolled.length === 0 ? <Choice primary icon={<IcoPeople />} label="Agrega a la primera persona" hint="Nombre y WhatsApp" onClick={() => onView({ id: 'add-person' })} /> : null}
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
            <span className="person-name">{p.name}{p.self ? ' (tú)' : ''}</span>
            <Status kind={paid ? 'paid' : 'wait'}>{paid ? 'Pagado' : 'Pendiente'}</Status>
            {paid && rows.length ? <button type="button" className="link-btn" onClick={() => onView({ id: 'paid', chargeId: ([...rows].reverse().find((c) => c.status === 'PAID') ?? rows[0]).id })}>Ver comprobante</button> : null}
            {paid || !groupLink || p.self ? null : <a className="link-btn" href={whatsappUrl(p.tel, text)} target="_blank" rel="noopener noreferrer">Recordar por WhatsApp</a>}
            {p.self ? (() => {
              // Your own share is marked by hand: it never goes through CoDi.
              const mineRows = [...rows].sort((a, b) => (a.period ?? 1) - (b.period ?? 1));
              const next = mineRows.find((c) => c.status !== 'PAID');
              const last = [...mineRows].reverse().find((c) => c.status === 'PAID' && c.via === 'CASH');
              return (
                <>
                  {next ? <button type="button" className="link-btn" onClick={() => p0.onSelfPaid(next.id, true)}>Ya puse mi parte ({pesos(next.amount)})</button> : null}
                  {last ? <button type="button" className="link-btn" onClick={() => p0.onSelfPaid(last.id, false)}>Quitar mi pago</button> : null}
                </>
              );
            })() : null}
          </div>
        );
      })}
      <LinkState link={groupLink} failed={failed} />
      {enrolled.length === 0 ? <p className="hint">Cuando agregues personas, aquí podrás pegar el enlace en el grupo.</p> : null}
      {groupLink && enrolled.length ? (
        <>
          <a className="choice primary" href={whatsappShareUrl(`Paga tu parte de ${v?.name || 'la vaquita'}: toca tu nombre. ${groupLink}`)} target="_blank" rel="noopener noreferrer">Pegar en el grupo</a>
          <Choice label="Mostrar QR" hint="El QR de esta página, no el del banco" onClick={() => onView({ id: 'group' })} />
          <a className="choice" href={whatsappShareUrl(allText)} target="_blank" rel="noopener noreferrer">Recordar a todos</a>
        </>
      ) : null}
      {people.some((x) => x.self) ? null : <Choice label="Sumarme a la vaquita" hint="Si tú también aportas" onClick={() => onView({ id: 'join-self' })} />}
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
      {link ? <a className="choice primary" href={whatsappShareUrl(`Mira quién falta en ${v?.name || 'la vaquita'}. ${link}`)} target="_blank" rel="noopener noreferrer">Pegar en el grupo</a> : null}
    </section>
  );
}
