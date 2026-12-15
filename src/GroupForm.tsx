// Creating a group with a monthly fee (a workshop): a cycle from a first to a last month. People join with a link
// at any time and their charges write themselves every month (see group.ts).
import { useEffect, useState, type FormEvent, type RefObject } from 'react';
import { monthName, parseAmount, shiftMonth, thisMonth } from './model';
import { cycleStart, type Plan } from './plans';
import { MAX_HEADS, pesos } from './vaquita';
import { Alert, Choice, Field, Title, Volver } from './ui';

const MAX_MONTHS = 24;
const DAYS = Array.from({ length: 28 }, (_, i) => i + 1);

const monthLabel = (ym: string) => `${monthName(ym)} ${ym.slice(0, 4)}`;
const monthsBetween = (from: string, to: string) => (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7)) + 1;

/** What was typed, kept by the screen around this form. */
export type GroupDraft = { name: string; fee: string; start: string; end: string; day: string; enrol: string; places: string; voluntary?: boolean };

export function GroupForm({ busy, formError, account, onCreate, onBack, draft, review, onReview }: {
  busy: boolean;
  formError: string;
  /** The receiving account, already masked. */
  account: string;
  onCreate: (input: { name: string; capacity: number; plans: Plan[] }) => void;
  onBack: () => void;
  draft: RefObject<GroupDraft | null>;
  /** The review card, not the form. */
  review: boolean;
  onReview: (review: boolean) => void;
}) {
  const saved = draft.current;
  const [name, setName] = useState(saved?.name ?? '');
  const [fee, setFee] = useState(saved?.fee ?? '');
  const [start, setStart] = useState(() => saved?.start ?? cycleStart(new Date()));
  const [end, setEnd] = useState(() => saved?.end ?? shiftMonth(cycleStart(new Date()), 9));
  const [day, setDay] = useState(saved?.day ?? '5');
  const [enrol, setEnrol] = useState(saved?.enrol ?? '');
  const [places, setPlaces] = useState(saved?.places ?? '');
  // Voluntary cooperation: the monthly amount is only a suggestion and each person chooses how much to give.
  const [voluntary, setVoluntary] = useState(saved?.voluntary ?? false);
  useEffect(() => { draft.current = { name, fee, start, end, day, enrol, places, voluntary }; });

  // From a year back (a cycle already running) to two years ahead.
  const starts = Array.from({ length: 37 }, (_, i) => shiftMonth(thisMonth(), i - 12));
  const ends = Array.from({ length: MAX_MONTHS }, (_, i) => shiftMonth(start, i));
  const lastMonth = ends.includes(end) ? end : shiftMonth(start, 9);
  const months = monthsBetween(start, lastMonth);

  const missing: string[] = [];
  if (name.trim().length < 2) missing.push('el nombre');
  if (!(parseAmount(fee) > 0)) missing.push(voluntary ? 'la aportación sugerida' : 'la cuota mensual');
  if (lastMonth < thisMonth()) missing.push('un mes final que no haya pasado');
  if (enrol.trim() && !(parseAmount(enrol) > 0)) missing.push('la inscripción (o déjala vacía)');
  const cupo = places.trim() ? Number(places) : 0;
  if (places.trim() && !(Number.isInteger(cupo) && cupo >= 1 && cupo <= MAX_HEADS)) missing.push(`el cupo (de 1 a ${MAX_HEADS}, o vacío)`);
  const ready = missing.length === 0;

  const create = () => {
    if (!ready || busy || !account) return;
    const monthly: Plan = { id: 'mensualidad', kind: 'MONTHLY', concept: voluntary ? 'Aportación' : 'Mensualidad', amount: parseAmount(fee), accountId: '', start, months, dueDay: Number(day), ...(voluntary ? { voluntary: true } : {}) };
    const once: Plan[] = enrol.trim() ? [{ id: 'inscripcion', kind: 'ONCE', concept: 'Inscripción', amount: parseAmount(enrol), accountId: '' }] : [];
    onCreate({ name: name.trim().replace(/\s+/g, ' '), capacity: cupo, plans: [...once, monthly] });
  };

  if (review) {
    return (
      <section className="stack">
        <Title kicker="Nuevo grupo">Revisa tu grupo</Title>
        {formError ? <Alert>{formError}</Alert> : null}
        <div className="stat" role="status">
          <p><strong>Nombre:</strong> {name.trim()}</p>
          <p><strong>{voluntary ? 'Aportación sugerida al mes' : 'Cuota mensual'}:</strong> {pesos(parseAmount(fee))}</p>
          {voluntary ? <p><strong>Cooperación:</strong> voluntaria; cada persona pone la cantidad que quiera</p> : null}
          <p><strong>Ciclo:</strong> de {monthLabel(start).toLowerCase()} a {monthLabel(lastMonth).toLowerCase()} ({months} {months === 1 ? 'mes' : 'meses'})</p>
          <p><strong>Se paga:</strong> el día {day} de cada mes</p>
          <p><strong>Inscripción:</strong> {enrol.trim() ? `${pesos(parseAmount(enrol))}, una sola vez` : 'Sin costo'}</p>
          <p><strong>Cupo:</strong> {cupo ? `${cupo} lugares` : 'Sin límite'}</p>
          <p><strong>Cuenta receptora:</strong> {account || 'Sin cuenta activa'}</p>
        </div>
        <p className="hint">Quien se apunte cuando el ciclo ya empezó paga desde el mes siguiente, salvo que pida pagar completo el mes en curso.</p>
        <Choice primary label={busy ? 'Un momento…' : 'Crear grupo'} disabled={!account || busy} onClick={create} />
        <Choice label="Editar" hint="Vuelve al formulario con los datos intactos" onClick={() => onReview(false)} />
      </section>
    );
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (ready) onReview(true);
  };
  return (
    <section className="stack">
      <Title kicker="Nuevo grupo">Grupo con cuota mensual</Title>
      <form className="stack" onSubmit={submit}>
        {formError ? <Alert>{formError}</Alert> : null}
        <Field label="Nombre"><input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Ej.: Taller de danza" autoComplete="off" /></Field>
        <label className="check">
          <input type="checkbox" checked={voluntary} onChange={(e) => setVoluntary(e.target.checked)} />
          <span>Es de cooperación voluntaria: cada quien aporta lo que quiera</span>
        </label>
        <Field label={voluntary ? 'Aportación sugerida al mes' : 'Cuota mensual'} hint={voluntary ? 'Solo se les sugiere. Cada persona escribe cuánto da al pagar.' : undefined}><input inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} placeholder="Ej.: 130" /></Field>
        <Field label="Mes de inicio">
          <select value={start} onChange={(e) => setStart(e.target.value)}>
            {(starts.includes(start) ? starts : [start, ...starts]).map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
        </Field>
        <Field label="Mes final">
          <select value={lastMonth} onChange={(e) => setEnd(e.target.value)}>
            {ends.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
        </Field>
        <Field label="Día de pago de cada mes">
          <select value={day} onChange={(e) => setDay(e.target.value)}>
            {DAYS.map((d) => <option key={d} value={d}>Día {d}</option>)}
          </select>
        </Field>
        <Field label="Inscripción (opcional, una sola vez)"><input inputMode="decimal" value={enrol} onChange={(e) => setEnrol(e.target.value)} placeholder="Ej.: 40" /></Field>
        <Field label="Cupo (opcional)"><input inputMode="numeric" value={places} onChange={(e) => setPlaces(e.target.value)} placeholder="Sin límite" /></Field>
        {!ready ? <p className="hint">Te falta: {missing.join(', ')}.</p> : null}
        <Choice primary type="submit" label="Revisar el grupo" disabled={!ready} />
      </form>
      <Volver label="Cambiar la forma de armarla" onClick={onBack} />
    </section>
  );
}
