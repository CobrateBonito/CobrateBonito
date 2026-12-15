// People: the list, what is registered about each one (and who helps them pay), correcting or completing it,
// and choosing WHICH registered number gets a CoDi request on a given day.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { StageProps } from './screens';
import { chargeKind, money, pageOf, type Chg, type Per } from './model';
import { codiNumber, keepsPhone } from './group';
import { emblemOf } from './emblems';
import { EmblemMark } from './EmblemMark';
import { destinations } from './comprobante';
import { digits, helperGaps, helpersOf, payProblem } from './payers';
import { PayersFields, PictureStep, SendToChoice, usePayers, usePicture } from './pickers';
import { keyState } from './keyring';
import { Alert, Avatar, Choice, Field, IcoCheck, IcoPeople, IcoPhone, RevealNumbers, Status, Tel, Title, WhoLine } from './ui';
import { maskTel, useNumbersShown } from './reveal';

const busyLabel = 'Un momento…';

function Missing({ onHome }: { onHome: () => void }) {
  return (
    <section className="stack">
      <h1>No encontramos a esa persona</h1>
      <Choice primary label="Ir al inicio" onClick={onHome} />
    </section>
  );
}

/** Everyone the collector charges, three at a time. Toca el nombre para ver y corregir sus datos. */
export function People({ people: all, page, onView }: StageProps & { page: number }) {
  const people = all.filter((x) => x.status !== 'RELEASED').sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const slice = pageOf(people, page);
  return (
    <section className="stack">
      <Title kicker="Tu lista">Personas</Title>
      <p className="lead">{people.length ? 'Toca un nombre para ver o corregir sus datos.' : 'Aún no hay personas.'}</p>
      {slice.rows.map((p) => {
        const gaps = helpersOf(p).some((h) => helperGaps(h).length > 0);
        return (
          <button key={p.id} type="button" className="person" onClick={() => onView({ id: 'person-data', personId: p.id })}>
            <Avatar person={p} />
            <span className="person-name">{p.name}</span>
            {gaps ? <Status kind="wait">Faltan datos</Status> : <span className="person-amt"><Tel tel={p.tel} /></span>}
          </button>
        );
      })}
      {slice.more ? <Choice label={slice.more.label} hint={slice.more.hint} onClick={() => onView({ id: 'people', page: slice.more!.page })} /> : null}
      <Choice primary icon={<IcoPeople />} label="Agregar persona" hint="Nombre y WhatsApp" onClick={() => onView({ id: 'add-person' })} />
    </section>
  );
}

/** What is registered about one person, and who helps them pay. */
export function PersonData({ project, charges, people, personId, busy, onView, onOpenPerson, onSeat }: StageProps & { personId: string }) {
  const person = people.find((x) => x.id === personId);
  const [leaving, setLeaving] = useState(false);
  if (!person) return <Missing onHome={() => onView({ id: 'home' })} />;
  const helpers = helpersOf(person);
  const picture = person.photo ? 'su foto (con su permiso)' : emblemOf(person.emblem) ? `${emblemOf(person.emblem)!.glyph} ${emblemOf(person.emblem)!.name}` : 'todavía no tiene';
  const gets = destinations(person.tel, helpers, person.sendTo, 4).find((d) => d.chosen);
  return (
    <section className="stack">
      <WhoLine name={person.name} person={person} />
      <h1>Sus datos</h1>
      <div className="stat">
        <p><strong>Su WhatsApp:</strong> <Tel tel={person.tel} /></p>
        <p><strong>Su imagen:</strong> {picture}</p>
        {keyState(person) !== 'none' ? <p className="hint">Su imagen ya no se cambia porque tiene llavero: el llavero impreso lleva esa imagen.</p> : null}
        <p><strong>Cómo paga:</strong> {helpers.length ? 'desde otro número con CoDi' : 'desde su WhatsApp'}</p>
      </div>
      <RevealNumbers />
      {helpers.map((h, i) => {
        const gaps = helperGaps(h);
        return (
          <div key={h.tel + i} className="stat">
            <p><strong>{h.name ? `${h.name}${h.rel ? ` (${h.rel})` : ''}` : 'Número con CoDi'}:</strong> <Tel tel={h.tel} /></p>
            {gaps.length ? <Status kind="wait">Falta: {gaps.join(' y ')}</Status> : null}
          </div>
        );
      })}
      {helpers.length ? (
        <p className="hint">Sus códigos y comprobantes se mandan a: {gets?.label ?? 'su celular'}.</p>
      ) : null}
      <Choice primary mark="💰" label="Cobrarle" onClick={() => onOpenPerson(person.id)} />
      <Choice icon={<IcoPeople />} label="Corregir su nombre o WhatsApp" onClick={() => onView({ id: 'person-edit', personId, part: 'own' })} />
      {keyState(person) === 'none' ? <Choice icon={<IcoPeople />} label="Cambiar su imagen" hint="Otro dibujo u otra foto" onClick={() => onView({ id: 'person-edit', personId, part: 'picture' })} /> : null}
      <Choice icon={<IcoPeople />} label={helpers.length ? 'Corregir su otro número' : 'Agregar otro número para pagar'} hint={helpers.length ? 'Cambiar o quitar' : 'Si paga desde otro celular con CoDi'} onClick={() => onView({ id: 'person-edit', personId, part: 'helpers' })} />
      <Choice danger label="Dar de baja" hint="Queda libre su lugar" onClick={() => setLeaving(true)} />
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

/** Change the drawing or the photo. Only while the person has no keychain: the printed keychain carries that image. */
export function PersonEditPicture({ people, personId, busy, formError, onSavePicture, onInterceptBack, onView }: StageProps & { personId: string }) {
  const person = people.find((x) => x.id === personId);
  const [error, setError] = useState('');
  const [chosen, setChosen] = useState(false);
  // Drawings that the OTHER people hold are never offered again; this person's own drawing is free to swap.
  const taken = people.filter((x) => x.id !== personId && x.status !== 'RELEASED' && x.emblem).map((x) => x.emblem as string);
  const pic = usePicture(taken, setError);
  const backRef = useRef<() => boolean>(() => false);
  backRef.current = () => {
    setError('');
    if (chosen) { setChosen(false); return true; }
    if (pic.pic !== 'menu') { pic.setPic('menu'); return true; }
    return false;
  };
  useEffect(() => {
    onInterceptBack(() => backRef.current());
    return () => onInterceptBack(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!person) return <Missing onHome={() => onView({ id: 'home' })} />;
  const back = () => onView({ id: 'person-data', personId });
  if (keyState(person) !== 'none') {
    return (
      <section className="stack">
        <WhoLine name={person.name} person={person} />
        <h1>Su imagen ya no se cambia</h1>
        <Alert>{person.name.split(' ')[0]} ya tiene llavero, y el llavero impreso lleva su imagen actual.</Alert>
      </section>
    );
  }
  if (chosen) {
    const e = emblemOf(pic.emblem);
    return (
      <section className="stack">
        <WhoLine name={person.name} person={person} />
        <h1>¿Usar esta imagen?</h1>
        {pic.photo ? <img className="shot" alt={`Foto de ${person.name}`} src={pic.photo} /> : e ? <p className="lead"><EmblemMark emblem={e} className="emblem-big" /> {e.name}</p> : null}
        <p className="hint">Después de que tenga llavero ya no se podrá cambiar.</p>
        {formError || error ? <Alert>{formError || error}</Alert> : null}
        <Choice primary icon={<IcoCheck />} label={busy ? busyLabel : 'Guardar esta imagen'} onClick={() => onSavePicture(person.id, pic.photo ? { photo: pic.photo } : { emblem: pic.emblem })} />
        <Choice label="Elegir otra" onClick={() => setChosen(false)} />
      </section>
    );
  }
  return (
    <section className="stack">
      <WhoLine name={person.name} person={person} />
      {error ? <Alert>{error}</Alert> : null}
      <PictureStep p={pic} who="other" setError={setError} onChosen={() => setChosen(true)} />
      <Choice label="No cambiar nada" onClick={back} />
    </section>
  );
}

/** Correct the name and the WhatsApp of the person. */
export function PersonEditOwn({ people, personId, busy, formError, onSaveOwn, onView }: StageProps & { personId: string }) {
  const person = people.find((x) => x.id === personId);
  const [error, setError] = useState('');
  const shown = useNumbersShown();
  if (!person) return <Missing onHome={() => onView({ id: 'home' })} />;
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const name = String(data.get('name') || '').trim().replace(/\s+/g, ' ');
    // Hidden number left empty: it stays as it was.
    const tel = digits(String(data.get('tel') || '')) || (shown ? '' : person.tel);
    if (name.length < 2) { setError('Escribe el nombre.'); return; }
    if (tel.length !== 10) { setError('El WhatsApp debe tener 10 números.'); return; }
    setError('');
    onSaveOwn(person.id, { name, tel });
  };
  return (
    <section className="stack">
      <WhoLine name={person.name} person={person} />
      <h1>Corregir sus datos</h1>
      {error || formError ? <Alert>{error || formError}</Alert> : null}
      <form className="stack" onSubmit={submit}>
        <Field label="Nombre completo"><input name="name" defaultValue={person.name} autoComplete="off" required /></Field>
        <Field label="WhatsApp, 10 números"><input name="tel" defaultValue={shown ? person.tel : ''} placeholder={shown ? undefined : maskTel(person.tel)} inputMode="numeric" autoComplete="off" required={shown} /></Field>
        {shown ? null : <p className="hint">Déjalo vacío si el número no cambia, o muestra los números para verlo completo.</p>}
        <RevealNumbers />
        <p className="hint">Los cobros que todavía no pagan se corrigen con el nombre y el número nuevos.</p>
        <Choice primary type="submit" icon={<IcoCheck />} label={busy ? busyLabel : 'Guardar'} />
      </form>
    </section>
  );
}

/** Complete, correct or remove who helps the person pay, and choose where codes and receipts go by default. */
export function PersonEditHelpers({ people, personId, busy, formError, onSaveHelpers, onView }: StageProps & { personId: string }) {
  const person = people.find((x) => x.id === personId);
  const saved = person ? helpersOf(person) : [];
  const pay = usePayers({ mode: saved.length ? 'helper' : '', helpers: saved.length ? saved : undefined, sendTo: person?.sendTo ?? '' });
  const [error, setError] = useState('');
  if (!person) return <Missing onHome={() => onView({ id: 'home' })} />;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const problem = payProblem(pay.mode, pay.helpers, 'other');
    if (problem) { setError(problem); return; }
    setError('');
    onSaveHelpers(person.id, { helpers: pay.clean, sendTo: pay.sendTel(person.tel), consentShared: pay.clean.length > 0 });
  };

  return (
    <form className="stack" onSubmit={submit}>
      <WhoLine name={person.name} person={person} />
      {error || formError ? <Alert>{error || formError}</Alert> : null}
      <PayersFields p={pay} who="other" title />
      {pay.clean.length ? <SendToChoice p={pay} own={person.tel} who="other" /> : null}
      <Choice primary type="submit" icon={<IcoCheck />} label={busy ? busyLabel : 'Guardar'} />
    </form>
  );
}

/** Which registered number gets the CoDi request today: the person's own or one of their helpers. */
export function ChargeTo({ charge, people, busy, onRequest, onView }: StageProps & { charge: Chg | undefined }) {
  if (!charge) return <Missing onHome={() => onView({ id: 'home' })} />;
  const person: Per | undefined = people.find((x) => x.id === charge.personId);
  const dests = destinations(person?.tel ?? charge.tel, person ? helpersOf(person) : [], person ? codiNumber(person) : undefined, 4);
  return (
    <section className="stack" data-guion="pedir">
      <WhoLine name={person?.name ?? charge.personName} person={person} />
      <h1>¿A quién le pedimos el pago?</h1>
      <p className="amount">{money(charge.amount)}</p>
      <p className="lead">El banco le manda el aviso a ese celular. Debe tener CoDi.</p>
      {chargeKind(charge) === 'wait' && charge.pushTel ? <Status kind="wait">Ya se pidió a {dests.find((d) => d.tel === charge.pushTel)?.label ?? 'otro número'}</Status> : null}
      {dests.map((d, i) => (
        <Choice
          key={d.tel}
          primary={i === 0}
          mark={i === 0 ? '💬' : undefined}
          icon={<IcoPhone />}
          label={busy ? busyLabel : d.label}
          hint={`Celular ${d.sub}${d.chosen ? ' · el que prefiere' : ''}`}
          onClick={() => onRequest(charge.id, d.tel)}
        />
      ))}
    </section>
  );
}
