// Places (cupos) screens for the collector: hub, who has a place, one person, signup QR and settings.
import { useEffect, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import type { StageProps } from './screens';
import { CASH_ENABLED } from './features';
import { money, monthName, pageOf, parseAmount, shiftMonth, thisMonth, ready, type Kind, type Per, CASH_ONLY } from './model';
import { emblemOf } from './emblems';
import { groupPlan, keepsPhone } from './group';
import { MAX_PLANS, cycleEnd, cycleStart, duePlans, type Plan } from './plans';
import { Alert, Avatar, WhoLine, Choice, Field, IcoAlert, IcoCash, IcoCheck, IcoPeople, IcoPhone, IcoQr, IcoClock, RevealNumbers, Status, Tel } from './ui';
import { signupState } from './vaquita';
import { signupLink, signupMessage, whatsappShareUrl } from './links';
import {
  confirmedCount, freeSpots, isFull, occupied, placeState, placesOn, type PlaceState,
} from './places';

const busyLabel = 'Un momento…';

export { signupLink } from './links';

const WORDS: Record<PlaceState, { kind: Kind; text: string }> = {
  confirmed: { kind: 'paid', text: 'Lugar confirmado' },
  held: { kind: 'wait', text: 'Lugar apartado' },
  overdue: { kind: 'bad', text: 'Se venció el apartado' },
  pending: { kind: 'wait', text: 'Por aprobar' },
  waitlist: { kind: 'due', text: 'En lista de espera' },
  released: { kind: 'due', text: 'Sin lugar' },
};

export function PlacesHub({ project, people, charges, onView }: StageProps) {
  const now = new Date();
  if (!placesOn(project)) {
    return (
      <section className="stack">
        <h1>Lugares del taller</h1>
        <p className="lead">Pon cuántos lugares hay y recibe inscripciones con un código QR.</p>
        <Choice primary icon={<IcoPeople />} label="Activar lugares" hint="Cuántos lugares hay" onClick={() => onView({ id: 'places-settings' })} />
      </section>
    );
  }
  const taken = occupied(people, project, charges, now);
  const sure = confirmedCount(people, project, charges, now);
  const full = isFull(people, project, charges, now);
  return (
    <section className="stack">
      <h1>Lugares</h1>
      <div className="stat">
        <p><strong>{taken} de {project.capacity}</strong> lugares ocupados.</p>
        <p>{sure} confirmados. {freeSpots(people, project, charges, now)} libres.</p>
      </div>
      {full ? <Status kind="bad">Taller lleno</Status> : null}
      <Choice icon={<IcoCash />} label="Quién tiene lugar" hint="Confirmados y apartados" onClick={() => onView({ id: 'seats', page: 0 })} />
      <Choice primary icon={<IcoQr />} label="Enlace para unirse" hint="Quien entra se anota, sin aprobación" onClick={() => onView({ id: 'reg-qr' })} />
      <Choice icon={<IcoClock />} label="Ajustes" hint="Lugares y días de apartado" onClick={() => onView({ id: 'places-settings' })} />
    </section>
  );
}

export function Seats({ project, people, charges, page, only, onView }: StageProps & { page: number; only?: 'review' }) {
  const now = new Date();
  if (!placesOn(project)) return <PlacesHub {...({ project, people, charges, onView } as StageProps)} />;
  const list: { person: Per; state: PlaceState }[] = people
    .map((person) => ({ person, state: placeState(person, project, charges, now) }))
    .filter((x) => (only === 'review' ? x.state === 'pending' || x.state === 'waitlist' : x.state !== 'released' && x.state !== 'waitlist' && x.state !== 'pending'))
    .sort((a, b) => a.person.name.localeCompare(b.person.name, 'es'));
  const ordered = only === 'review' ? [...list.filter((x) => x.state === 'pending'), ...list.filter((x) => x.state === 'waitlist')] : list;
  const slice = pageOf(ordered, page);
  return (
    <section className="stack">
      <h1>{only === 'review' ? 'Inscripciones' : 'Quién tiene lugar'}</h1>
      {ordered.length ? null : <p className="lead">{only === 'review' ? 'No hay inscripciones por revisar.' : 'Todavía nadie tiene lugar.'}</p>}
      {slice.rows.map(({ person, state }) => (
        <button key={person.id} type="button" className="person" onClick={() => onView({ id: 'seat', personId: person.id })}>
          <Avatar person={person} />
          <span className="person-name">{person.name}</span>
          <Status kind={WORDS[state].kind}>{WORDS[state].text}</Status>
        </button>
      ))}
      {slice.more ? (
        <Choice label={slice.more.label} hint={slice.more.hint} onClick={() => onView({ id: 'seats', page: slice.more!.page, only })} />
      ) : null}
    </section>
  );
}

export function SeatDetail({ project, people, charges, accounts, personId, busy, onSeat, onCreateCharge, onView }: StageProps & { personId: string }) {
  const [leaving, setLeaving] = useState(false);
  const person = people.find((p) => p.id === personId);
  if (!person || !placesOn(project)) {
    return (
      <section className="stack">
        <h1>Ya no está</h1>
        <Choice primary label="Volver a lugares" onClick={() => onView({ id: 'places' })} />
      </section>
    );
  }
  const state = placeState(person, project, charges, new Date());
  const words = WORDS[state];
  const free = freeSpots(people, project, charges, new Date());
  const month = thisMonth();
  const due = (state === 'held' || state === 'confirmed' || state === 'overdue')
    ? duePlans(project.plans, person.id, charges, month).filter((d) => d.plan.accountId === CASH_ONLY || accounts.some((a) => a.id === d.plan.accountId)).slice(0, 2)
    : [];
  const feeCharge = charges.find((c) => c.personId === person.id && c.month === month);
  return (
    <section className="stack">
      <WhoLine name={person.name} person={person} />
      {emblemOf(person.emblem) && !person.photo ? <p className="hint">Su imagen: {emblemOf(person.emblem)!.name}</p> : null}
      <Status kind={words.kind}>{words.text}</Status>
      <div className="stat">
        <p><strong>Su WhatsApp:</strong> <Tel tel={person.tel} /></p>
        {person.helperInfo?.length
          ? person.helperInfo.map((h) => (
            <p key={h.tel}><strong>{h.name ? `${h.name}${h.rel ? ` (${h.rel})` : ''}` : 'Su otro número'}:</strong> <Tel tel={h.tel} />{person.sendTo === h.tel ? ' · le mandas sus códigos' : ''}</p>
          ))
          : null}
      </div>
      <RevealNumbers />
      {due.map((d, i) => (
        <Choice
          key={d.plan.id}
          primary={i === 0}
          icon={<IcoPhone />}
          label={`Cobrarle ${money(d.plan.amount)}`}
          hint={d.plan.kind === 'ONCE' ? `${d.plan.concept} (una sola vez)` : `${d.plan.concept} de ${monthName(month).toLowerCase()}, mes ${d.nth} de ${d.total}`}
          onClick={() => onCreateCharge(person.id, d.plan.concept, d.plan.amount, d.plan.accountId, d.confirms)}
        />
      ))}
      {feeCharge && !due.length ? (
        <Choice primary icon={<IcoPhone />} label={feeCharge.status === 'PAID' ? 'Ver su pago' : 'Ver su cobro'} hint={feeCharge.status === 'PAID' ? 'Enviar comprobante' : 'Mostrar el código para pagar'} onClick={() => onView({ id: feeCharge.status === 'PAID' ? 'receipt' : 'charge', chargeId: feeCharge.id })} />
      ) : null}
      {state === 'pending' ? (
        <p className="hint">Entró antes de que unirse fuera directo. Ya puedes cobrarle. Su lugar sigue guardado.</p>
      ) : null}
      {state === 'waitlist' ? (
        <>
          <Choice primary icon={<IcoPeople />} label={busy ? busyLabel : 'Darle lugar'} hint={free ? 'Hay lugar libre' : 'No hay lugar libre todavía'} onClick={() => onSeat(person.id, 'give')} />
          <Choice danger label="Quitar de la lista" onClick={() => onSeat(person.id, 'release')} />
        </>
      ) : null}
      {state === 'overdue' ? (
        <>
          <p className="hint">Pasaron los {project.holdDays} días y no ha pagado.</p>
          <Choice primary={!due.length} label={busy ? busyLabel : `Dejar ${project.holdDays} días más`} onClick={() => onSeat(person.id, 'extend')} />
          <Choice danger label="Dar de baja" hint="Queda libre su lugar" onClick={() => setLeaving(true)} />
        </>
      ) : null}
      {state === 'held' || state === 'confirmed' ? (
        <Choice danger label="Dar de baja" hint="Queda libre su lugar" onClick={() => setLeaving(true)} />
      ) : null}
      {leaving ? (
        <div className="stack">
          <Alert>{keepsPhone(project?.plans ?? [], charges, person.id) ? 'Todavía debe: se conserva su WhatsApp para recordarle. Se borran su foto, sus notas y sus otros números.' : 'Se borran su foto, sus teléfonos y sus notas.'} Solo queda “{person.name.trim().split(' ')[0]} (baja)” con sus cobros. Si regresa, tiene que inscribirse de nuevo.</Alert>
          <Choice danger label={busy ? busyLabel : 'Sí, dar de baja'} onClick={() => onSeat(person.id, 'release')} />
          <Choice label="No" onClick={() => setLeaving(false)} />
        </div>
      ) : null}
    </section>
  );
}

export function RegQr({ project, busy, onView, onToggleOpen, onToggleNames, onRotateToken, onGroupLink }: StageProps) {
  const [img, setImg] = useState('');
  const [failed, setFailed] = useState(false);
  const [shared, setShared] = useState<{ ok: boolean; text: string } | null>(null);
  const [asking, setAsking] = useState(false);
  const link = project ? signupLink(project.token) : '';
  // A vaquita whose list already closed (or is about to) cannot be reopened with this switch: the split is made.
  const listClosed = ['due', 'closed'].includes(signupState(project?.vaquita, Date.now()));
  useEffect(() => {
    if (!link) return;
    let alive = true;
    QRCode.toDataURL(link, { width: 640, margin: 2, errorCorrectionLevel: 'M' })
      .then((u) => { if (alive) { setImg(u); setFailed(false); } })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [link]);
  // The group's own link must exist before anyone signs up: the signup page sends each new person there to pay.
  const isGroup = !!project && !!groupPlan(project.plans);
  useEffect(() => {
    if (!isGroup) return;
    onGroupLink().catch(() => { /* this screen works without it; the link is made again the next time */ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.id, isGroup]);
  // A group with a monthly fee can be joined with or without a limit of places.
  if (!project || (!groupPlan(project.plans) && !placesOn(project))) {
    return (
      <section className="stack">
        <h1>Código para inscribir</h1>
        <p className="lead">Primero activa los lugares.</p>
        <Choice primary label="Activar lugares" onClick={() => onView({ id: 'places-settings' })} />
      </section>
    );
  }
  const message = signupMessage(project.name || '');

  // Making a new code kills the one already shared: it asks first, like a new keychain code does.
  if (asking) {
    return (
      <section className="stack">
        <h1>¿Hacer un código nuevo?</h1>
        <p className="lead">{project.name || 'Mi proyecto'}</p>
        <Alert>El código QR y el enlace que ya compartiste dejarán de servir al momento. Quien los tenga no podrá apuntarse; tendrás que mandar el código nuevo.</Alert>
        <Choice danger icon={<IcoAlert />} label={busy ? 'Un momento…' : 'Sí, hacer un código nuevo'} onClick={() => { setAsking(false); onRotateToken(); }} />
        <Choice label="No, dejarlo como está" onClick={() => setAsking(false)} />
      </section>
    );
  }

  // The same page the QR opens, to send by WhatsApp or any other way. Nothing leaves the phone by itself.
  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: project.name || 'Inscripción', text: message, url: link });
        setShared(null);
        return;
      }
      await navigator.clipboard.writeText(link);
      setShared({ ok: true, text: 'Enlace copiado. Pégalo donde quieras mandarlo.' });
    } catch (e) {
      // The person closing the share sheet is not an error.
      if ((e as Error).name === 'AbortError') return;
      setShared({ ok: false, text: 'No se pudo compartir. Mantén el dedo sobre el enlace para copiarlo.' });
    }
  };

  return (
    <section className="stack">
      <h1>Código para apuntarse</h1>
      <p className="who-line">{project.name || 'Mi proyecto'}</p>
      {failed ? <Alert>No se pudo hacer el código. Intenta de nuevo.</Alert> : img ? <img className="shot" alt={`Código QR para apuntarse ${groupPlan(project.plans) ? 'al grupo' : 'a la vaquita'}`} src={img} /> : null}
      <p className="lead">Quien lo escanee se apunta a {groupPlan(project.plans) ? 'este grupo' : 'esta vaquita'}.</p>
      <div className="linkbox">
        <p><strong>O manda este enlace:</strong></p>
        <p className="link-text">{link}</p>
      </div>
      {project.open && !listClosed ? null : <Alert>{listClosed ? 'La inscripción de esta vaquita ya terminó y el monto quedó repartido. Para sumar a alguien, usa Agregar persona.' : 'Las inscripciones están cerradas: quien abra el enlace verá que no hay lugar por ahora.'}</Alert>}
      {shared?.ok ? <p className="note" role="status"><IcoCheck /><span>{shared.text}</span></p> : null}
      {shared && !shared.ok ? <Alert>{shared.text}</Alert> : null}
      <Choice primary mark="💬" label="Mandar el enlace por WhatsApp" hint="Eliges a quién; tú tocas Enviar" onClick={() => window.open(whatsappShareUrl(`${message}

${link}`), '_blank', 'noopener')} />
      <Choice icon={<IcoQr />} label="Compartir o copiar el enlace" hint="Mensajes, correo u otra app" onClick={() => { void share(); }} />
      {listClosed ? null : <Choice icon={<IcoPhone />} label={project.open ? 'Cerrar inscripciones' : 'Abrir inscripciones'} hint={project.open ? 'Nadie más podrá inscribirse' : 'Cualquiera con el enlace podrá inscribirse'} onClick={onToggleOpen} />}
      <Choice icon={<IcoPeople />} label={project.showNames ? 'Ocultar los nombres' : 'Mostrar los nombres'} hint={project.showNames ? 'Quien abra el enlace ve quién ya se apuntó' : 'Quien abra el enlace solo ve cuántos se apuntaron'} onClick={onToggleNames} />
      <Choice icon={<IcoQr />} label={busy ? busyLabel : 'Hacer un código nuevo'} hint="El código y el enlace anteriores dejan de servir" onClick={() => setAsking(true)} />
    </section>
  );
}

type Slot = { kind: 'ONCE' | 'MONTHLY'; concept: string; amount: string; accountId: string; start: string; months: string; id?: string; dueDay?: number; voluntary?: boolean };

const emptySlot = (): Slot => ({ kind: 'ONCE', concept: '', amount: '', accountId: '', start: cycleStart(new Date()), months: '' });

function toSlot(p: Plan): Slot {
  return { kind: p.kind, concept: p.concept, amount: String(p.amount), accountId: p.accountId, start: p.start ?? cycleStart(new Date()), months: String(p.months ?? 10), id: p.id, dueDay: p.dueDay, voluntary: p.voluntary };
}

export function PlacesSettings({ project, accounts, busy, formError, onSaveProject }: StageProps) {
  // Only saved data is filled in. Everything else starts empty, with a gray example that disappears on typing.
  const initial: Slot[] = [...(project?.plans ?? []).map(toSlot), emptySlot(), emptySlot()].slice(0, MAX_PLANS);
  const [slots, setSlots] = useState<Slot[]>(initial);
  const [shown, setShown] = useState(project?.plans.length ? Math.max(1, project.plans.length) : 1);
  const [error, setError] = useState('');
  // A group with a monthly fee may have no limit of places.
  const group = !!groupPlan(project?.plans ?? []);
  const set = (i: number, patch: Partial<Slot>) => setSlots(slots.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const base = cycleStart(new Date());
  const around = Array.from({ length: 15 }, (_, k) => shiftMonth(base, k - 2));
  // A group that started long ago keeps its first month on the list.
  const startOptions = [...new Set([...initial.map((s) => s.start), ...around])].sort();

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const plans: Plan[] = [];
    for (let i = 0; i < shown; i++) {
      const s = slots[i];
      const amount = parseAmount(s.amount);
      if (!(amount > 0)) {
        // Not used: an untouched slot, or a saved charge whose amount was erased to remove it.
        if (i < (project?.plans.length ?? 0) || (!s.concept.trim() && !s.amount.trim() && !s.accountId)) continue;
        setError(`Escribe cuánto es el cobro ${i + 1}.`);
        return;
      }
      if (!s.accountId) { setError(`Elige la cuenta del cobro ${i + 1}.`); return; }
      const months = Number(s.months.replace(/\D/g, '') || '10');
      if (s.kind === 'MONTHLY' && !(months >= 1 && months <= 24)) { setError(`En el cobro ${i + 1}, los meses van de 1 a 24.`); return; }
      const concept = s.concept.trim() || (s.kind === 'ONCE' ? 'Inscripción' : s.voluntary ? 'Aportación' : 'Mensualidad');
      plans.push(s.kind === 'ONCE'
        ? { id: s.id ?? `p${i + 1}`, kind: 'ONCE', concept, amount, accountId: s.accountId }
        : { id: s.id ?? `p${i + 1}`, kind: 'MONTHLY', concept, amount, accountId: s.accountId, start: s.start, months, dueDay: s.dueDay, ...(s.voluntary ? { voluntary: true } : {}) });
    }
    if (new Set(plans.map((p) => p.concept.toLowerCase())).size < plans.length) { setError('Cada cobro necesita un nombre distinto.'); return; }
    setError('');
    onSaveProject({
      name: String(d.get('name') || '').trim(),
      // Strict: "abc" or "-5" are not numbers (stripping the symbols would turn "-5" into 5).
      capacity: group && !String(d.get('capacity') || '').trim() ? 0 : /^\s*\d+\s*$/.test(String(d.get('capacity') || '')) ? Number(String(d.get('capacity')).trim()) : Number.NaN,
      holdDays: !String(d.get('hold') || '').trim() ? 5 : /^\s*\d+\s*$/.test(String(d.get('hold'))) ? Number(String(d.get('hold')).trim()) : Number.NaN,
      plans,
    });
  };

  return (
    <section className="stack">
      <h1>Lugares y cobros</h1>
      <form className="stack" onSubmit={submit}>
        <Field label="Nombre del proyecto"><input name="name" defaultValue={project?.name ?? ''} autoComplete="off" placeholder="Ej. Cena de cumpleaños" /></Field>
        <Field label="¿Cuántos lugares hay?"><input name="capacity" required={!group} inputMode="numeric" defaultValue={project?.capacity ? String(project.capacity) : ''} placeholder={group ? 'Sin límite' : 'Ej. 12'} /></Field>
        <Field label="¿Cuántos días se aparta un lugar?"><input name="hold" inputMode="numeric" defaultValue={project?.capacity ? String(project.holdDays) : ''} placeholder="Ej. 5" /></Field>
        <p className="hint">El apartado solo vence para quien se inscribió por el código, y aún no paga.</p>

        {slots.slice(0, shown).map((s, i) => (
          <fieldset key={i} className="stack plan">
            <legend className="who-line">Cobro {i + 1}</legend>
            {i === 0 ? <p className="hint">Es el cobro inicial: cuando lo paguen, el lugar queda confirmado.</p> : null}
            <Field label="¿Cómo se llama?"><input value={s.concept} onChange={(e) => set(i, { concept: e.target.value })} autoComplete="off" placeholder={s.kind === 'ONCE' ? 'Ej. Inscripción' : s.voluntary ? 'Ej. Aportación' : 'Ej. Mensualidad'} /></Field>
            <Field label="¿Cuánto es? (pesos)"><input value={s.amount} onChange={(e) => set(i, { amount: e.target.value })} inputMode="decimal" placeholder={s.kind === 'ONCE' ? 'Ej. 40' : 'Ej. 130'} /></Field>
            <p className="who-line">¿Cuándo se cobra?</p>
            <label className="check"><input type="radio" name={`kind${i}`} checked={s.kind === 'ONCE'} onChange={() => set(i, { kind: 'ONCE' })} /><span>Una sola vez</span></label>
            <label className="check"><input type="radio" name={`kind${i}`} checked={s.kind === 'MONTHLY'} onChange={() => set(i, { kind: 'MONTHLY' })} /><span>Cada mes</span></label>
            {s.kind === 'MONTHLY' ? (
              <div className="stack">
                <Field label="¿Cuántos meses?"><input value={s.months} onChange={(e) => set(i, { months: e.target.value })} inputMode="numeric" placeholder="Ej. 10" /></Field>
                <Field label="¿Desde qué mes?">
                  <select value={s.start} onChange={(e) => set(i, { start: e.target.value })}>
                    {startOptions.map((m) => <option key={m} value={m}>{monthName(m)} {m.slice(0, 4)}</option>)}
                  </select>
                </Field>
                {s.dueDay ? (
                  <label className="check"><input type="checkbox" checked={!!s.voluntary} onChange={(e) => set(i, { voluntary: e.target.checked })} /><span>Cooperación voluntaria: el monto es solo una sugerencia</span></label>
                ) : null}
                <p className="hint">Termina en {monthName(cycleEnd({ id: 'x', kind: 'MONTHLY', concept: '', amount: 1, accountId: '', start: s.start, months: Number(s.months.replace(/\D/g, '')) || 10 })).toLowerCase()} {cycleEnd({ id: 'x', kind: 'MONTHLY', concept: '', amount: 1, accountId: '', start: s.start, months: Number(s.months.replace(/\D/g, '')) || 10 }).slice(0, 4)}.</p>
              </div>
            ) : null}
            <Field label="¿A qué cuenta llega?">
              <select value={s.accountId} onChange={(e) => set(i, { accountId: e.target.value })}>
                <option value="">Elige la cuenta</option>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.alias}{ready(a) ? '' : ' (aún no lista)'}</option>)}
                {CASH_ENABLED ? <option value={CASH_ONLY}>Solo efectivo</option> : null}
              </select>
            </Field>
            {i > 0 ? <Choice label="Quitar este cobro" onClick={() => { set(i, { amount: '' }); setShown(i); }} /> : null}
          </fieldset>
        ))}
        {shown < MAX_PLANS ? (
          <Choice
            icon={<IcoCash />}
            label="Añadir otro cobro"
            hint="Por ejemplo, la mensualidad"
            onClick={() => {
              // Suggest the usual second charge: monthly for the school cycle.
              // The usual second charge is monthly; nothing else is filled in.
              if (!slots[shown].amount) set(shown, { kind: 'MONTHLY' });
              setShown(shown + 1);
            }}
          />
        ) : null}
        <p className="hint">Al aprobar a alguien, su ficha te ofrece cobrarle lo que le toque con un solo botón. Los pagos extraordinarios se cobran desde Cobrar.</p>
        {formError || error ? <Alert>{error || formError}</Alert> : null}
        <Choice primary type="submit" label={busy ? busyLabel : 'Guardar'} />
      </form>
    </section>
  );
}
