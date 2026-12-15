// Screens added after the first MVP: "more options" and the monthly report.
import { SampleButton } from './SampleButton';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import type { StageProps } from './screens';

import { money, monthName, shiftMonth, thisMonth } from './model';
import { Alert, Choice, Field, IcoBank, IcoCash, IcoEye, IcoKey, IcoPeople, IcoQr, SignOut, Status, Title, Volver } from './ui';
import { canCharge } from './places';
import { buildReport, reportCsv } from './report';
import { feedback } from './feedback';
import { speak, stopSpeak, updateA11y, useA11y, type A11y } from './a11y';

export function More(p: StageProps) {
  const { project, projects, onView, onReset, signOut } = p;
  // One flat list: the old "Ver más" chain opened screens that were also called "Más opciones".
  return (
    <section className="stack" data-guion="mas">
      <Title kicker="Tu proyecto">Más opciones</Title>
      <Choice primary icon={<IcoCash />} label="Reporte del mes" hint="Quién pagó y quién falta" onClick={() => onView({ id: 'report', month: thisMonth() })} />
      <Choice icon={<IcoPeople />} label="Personas" hint="Corregir sus datos o dar de baja" onClick={() => onView({ id: 'people' })} />
      <Choice icon={<IcoKey />} label="Imágenes y llaveros" hint="Imágenes, escribir y activar llaveros" onClick={() => onView({ id: 'keyring-hub' })} />
      <Choice icon={<IcoBank />} label="Cuenta que recibe" hint="A dónde llega el dinero" onClick={() => onView({ id: 'accounts', page: 0 })} />
      {projects.length > 1 || !project ? <Choice icon={<IcoPeople />} label="Cambiar de proyecto" hint="Otra vaquita o cobro" onClick={() => onReset({ id: 'projects' })} /> : <Choice icon={<IcoPeople />} label="Nuevo proyecto" hint="Otra vaquita o cobro" onClick={() => onView({ id: 'new-project' })} />}
      <Choice icon={<IcoKey />} label={project?.archived ? 'Reactivar o borrar el proyecto' : 'Archivar o borrar el proyecto'} hint="Ya no lo necesito" onClick={() => onView({ id: 'end-project' })} />
      <Choice icon={<IcoQr />} label="Enlaces enviados" hint="Ver lo que mandaste y cancelarlo" onClick={() => onView({ id: 'links' })} />
      <Choice icon={<IcoEye />} label="Opciones generales" hint="Seguridad, privacidad, ayuda y ver mejor" onClick={() => onView({ id: 'settings' })} />
      {signOut ? <SignOut signOut={signOut} /> : null}
    </section>
  );
}

/** What belongs to the whole account, not to one vaquita. Reached from the list of projects and from each one. */
export function Settings(p: StageProps) {
  const { onView, signOut } = p;
  return (
    <section className="stack">
      <Title kicker="Tu cuenta">Más opciones</Title>
      <Choice icon={<IcoBank />} label="Cuenta que recibe" hint="A dónde llega el dinero" onClick={() => onView({ id: 'accounts', page: 0 })} />
      <Choice icon={<IcoKey />} label="Seguridad" hint="Verificación en dos pasos (opcional)" onClick={() => onView({ id: 'security' })} />
      <Choice icon={<IcoKey />} label="Términos y condiciones" hint="Las reglas para usar la app" onClick={() => onView({ id: 'terms' })} />
      <Choice icon={<IcoKey />} label="Aviso de privacidad" hint="Qué datos tratamos y qué puedes pedir" onClick={() => onView({ id: 'privacy' })} />
      <Choice mark="❓" label="Ayuda" hint="Qué es CoDi y qué revisa Pey" onClick={() => onView({ id: 'help' })} />
      <Choice icon={<IcoEye />} label="Ver mejor" hint="Voz, letra y colores" onClick={() => onView({ id: 'access' })} />
      <SampleButton {...p} />
      {signOut ? <SignOut signOut={signOut} /> : null}
      <p className="hint">Versión de la app: {__BUILD__}{__ENV__ ? ` · ${__ENV__}` : ''}</p>
      {/* The danger entry is deliberately plain and last, so it is not tapped by mistake. */}
      <Choice danger label="Zona de peligro" hint="Solo para quien configura la app" onClick={() => onView({ id: 'danger' })} />
    </section>
  );
}

function download(name: string, csv: string) {
  // The BOM makes Excel read the accents correctly.
  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function ReportView({ month, people, charges, accounts, onView, vista }: StageProps & { month: string }) {
  const simple = vista === 'simplificada';
  const [problem, setProblem] = useState('');
  const r = buildReport(month, people, charges, accounts, canCharge);
  const isNow = month >= thisMonth();
  const name = monthName(month);

  function save() {
    try {
      download(`reporte-${month}.csv`, reportCsv(r));
      setProblem('');
    } catch {
      setProblem('No se pudo guardar el archivo. Intenta de nuevo.');
    }
  }

  return (
    <section className="stack" data-guion="reporte">
      <h1>Reporte de {name.toLowerCase()}</h1>
      {r.rows.length ? (
        <div className="stat">
          <p><strong>Esperado:</strong> {money(r.expected)}</p>
          <p><strong>Recibido:</strong> {money(r.received)}</p>
          <p><strong>Falta:</strong> {money(r.pending)}</p>
          <p>Por celular: {money(r.codi)}. En efectivo: {money(r.cash)}.</p>
        </div>
      ) : (
        <>
          <p className="lead">En {name.toLowerCase()} no hay cobros.</p>
          {people.length || simple ? null : <Choice primary icon={<IcoPeople />} label="Agrega a la primera persona" hint="Nombre y WhatsApp" onClick={() => onView({ id: 'add-person' })} />}
        </>
      )}
      {r.withoutCharge ? <p className="hint">{r.withoutCharge} {r.withoutCharge === 1 ? 'persona sin cobro' : 'personas sin cobro'} este mes.</p> : null}
      {r.rows.map((row) => (
        <div key={row.personId} className="person" role="group" aria-label={row.name}>
          <span className="person-name">{row.name}</span>
          <span className="person-amt">{money(row.received)} de {money(row.expected)}</span>
          <Status kind={row.pending > 0 ? 'due' : 'paid'}>
            {row.pending > 0 ? `Falta ${money(row.pending)}` : simple ? 'Ya pagó' : 'Pagado'}
          </Status>
          {row.lines.filter((l) => l.paid).map((l) => (
            <div key={l.chargeId}>
              <small className="hint">
                {l.concept}: {l.via === 'CASH' ? 'efectivo' : 'por celular'}{l.account ? ` · recibe ${l.account}` : ''}
              </small>{' '}
              <button type="button" className="link-btn" onClick={() => onView({ id: 'paid', chargeId: l.chargeId })}>Ver comprobante</button>
            </div>
          ))}
        </div>
      ))}
      {problem ? <Alert>{problem}</Alert> : null}
      {simple ? null : (
        <>
          {r.rows.length ? <Choice primary label="Guardar como hoja de cálculo" hint="Se abre en Excel" onClick={save} /> : null}
          <Choice label="Mes anterior" hint={monthName(shiftMonth(month, -1))} onClick={() => onView({ id: 'report', month: shiftMonth(month, -1) })} />
          {!isNow ? <Choice label="Mes siguiente" hint={monthName(shiftMonth(month, 1))} onClick={() => onView({ id: 'report', month: shiftMonth(month, 1) })} /> : null}
        </>
      )}
    </section>
  );
}

const SWITCHES: { key: keyof A11y; label: string }[] = [
  { key: 'hc', label: 'Colores fuertes' },
  { key: 'xl', label: 'Letra extra grande' },
  { key: 'voice', label: 'Voz guía' },
  { key: 'sound', label: 'Sonido y vibración' },
];

/** "Ver mejor": voz, letra, colores y sonido. */
export function Access() {
  const set = useA11y();
  function flip(key: keyof A11y) {
    const next = !set[key];
    updateA11y({ [key]: next });
    if (key === 'voice') {
      if (next) speak('Listo. A partir de ahora te explico cada pantalla.');
      else stopSpeak();
    }
    if (key === 'sound' && next) feedback('ok');
  }
  return (
    <section className="stack" data-guion="ver-mejor">
      <h1>Ver mejor</h1>
      <p className="lead">Toca para activar o apagar. La pantalla se entiende aunque el sonido esté apagado.</p>
      {SWITCHES.map((s) => {
        const on = set[s.key];
        return (
          <button key={s.key} type="button" className="choice sw" role="switch" aria-checked={on} onClick={() => flip(s.key)}>
            <span className="choice-text"><span className="choice-label">{s.label}</span></span>
            <Status kind={on ? 'paid' : 'due'}>{on ? 'Activado' : 'Apagado'}</Status>
          </button>
        );
      })}
    </section>
  );
}

const WORD = 'BORRAR';

/** Wipes test data. Three deliberate steps: read the warning, type a word, type the code sent to the email. */
export function DangerZone({ onSendCode, onWipe, onView }: StageProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [word, setWord] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function sendCode(e: FormEvent) {
    e.preventDefault();
    if (word.trim().toUpperCase() !== WORD) { setError(`Escribe la palabra ${WORD} tal como aparece.`); return; }
    setBusy(true);
    setError('');
    const msg = await onSendCode();
    setBusy(false);
    if (msg) setError(msg);
    else setStep(3);
  }

  async function wipe(e: FormEvent) {
    e.preventDefault();
    if (!code.trim()) { setError('Escribe el código que llegó a tu correo.'); return; }
    setBusy(true);
    setError('');
    const msg = await onWipe(code);
    setBusy(false);
    if (msg) setError(msg);
  }

  return (
    <section className="stack danger-zone" data-guion={`peligro-${step}`}>
      <h1>Zona de peligro</h1>
      <Alert>Esto borra TODAS las vaquitas, TODAS las personas y TODOS los cobros de tu cuenta, no solo los de la vaquita abierta. No se puede deshacer. Úsalo solo con quien te ayuda a configurar la app.</Alert>
      <p className="hint">No se borran las cuentas que reciben. Los cobros que ya se mandaron a Pey no se cancelan allá.</p>
      {step === 1 ? (
        <Choice label="Entiendo, continuar" hint="Pide una confirmación más" onClick={() => setStep(2)} />
      ) : null}
      {step === 2 ? (
        <form className="stack" onSubmit={sendCode}>
          <Field label={`Para seguir, escribe ${WORD}`} error={error || undefined}><input value={word} onChange={(e) => setWord(e.target.value)} autoComplete="off" autoCapitalize="characters" /></Field>
          <Choice type="submit" label={busy ? 'Un momento…' : 'Mandar código a mi correo'} hint="Llega al correo con el que entras" />
        </form>
      ) : null}
      {step === 3 ? (
        <form className="stack" onSubmit={wipe}>
          <p className="lead">Te mandamos un código al correo. Escríbelo aquí.</p>
          <Field label="Código del correo" error={error || undefined}><input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" /></Field>
          <Choice danger type="submit" label={busy ? 'Borrando…' : 'Borrar vaquitas, personas y cobros'} />
        </form>
      ) : null}
      <Choice primary label="No borrar nada, volver" onClick={() => onView({ id: 'settings' })} />
    </section>
  );
}

/** Archive (hide, keep everything) or delete one project. Deleting asks for a typed word. */
export function EndProject({ project, onArchive, onDeleteProject, onView }: StageProps) {
  const [asking, setAsking] = useState(false);
  const [sure, setSure] = useState(false);
  const [word, setWord] = useState('');
  const [error, setError] = useState('');
  const name = project?.name || 'este proyecto';
  const modalRef = useRef<HTMLDivElement>(null);
  function remove(e: FormEvent) {
    e.preventDefault();
    if (word.trim().toUpperCase() !== WORD) { setError(`Escribe la palabra ${WORD} tal como aparece.`); return; }
    setError('');
    setSure(true);
  }

  // The last-chance dialog: focus goes to its first button when it opens and back to whatever
  // opened it when it closes; Tab stays inside it, Esc closes it, and tapping the backdrop
  // outside it closes it too.
  useEffect(() => {
    if (!sure) return;
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    modalRef.current?.querySelector('button')?.focus();
    return () => { prev?.focus(); };
  }, [sure]);

  function onModalKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') { e.stopPropagation(); setSure(false); return; }
    if (e.key !== 'Tab') return;
    const focusable = [...(modalRef.current?.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])') ?? [])]
      .filter((el) => !(el as HTMLElement).hasAttribute('disabled')) as HTMLElement[];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  return (
    <section className="stack">
      <Title kicker={name}>Archivar o borrar</Title>
      {project?.archived ? (
        <Choice primary icon={<IcoKey />} label="Reactivar el proyecto" hint="Vuelve a la lista principal" onClick={() => onArchive(false)} />
      ) : (
        <Choice primary icon={<IcoKey />} label="Archivar el proyecto" hint="Sale de la lista y se cierran las inscripciones; nada se borra" onClick={() => onArchive(true)} />
      )}
      {!asking ? (
        <Choice danger label="Borrar el proyecto" hint="Con sus personas, cobros y enlaces" onClick={() => setAsking(true)} />
      ) : (
        <form className="stack" onSubmit={remove}>
          <Alert>Se borran {name}, sus personas, sus cobros y sus enlaces. No se puede deshacer. Las cuentas que reciben no se tocan y los cobros ya enviados a Pey no se cancelan allá.</Alert>
          <Field label={`Para seguir, escribe ${WORD}`} error={error || undefined}><input value={word} onChange={(e) => setWord(e.target.value)} autoComplete="off" autoCapitalize="characters" /></Field>
          <Choice danger type="submit" label="Sí, borrar el proyecto" />
        </form>
      )}
      {sure ? (
        // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions, jsx-a11y/no-noninteractive-element-interactions -- the backdrop is not a control: it only closes the dialog on a pointer tap, and keyboard users close it with Esc.
        <div className="modal-back" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) setSure(false); }} onKeyDown={onModalKeyDown}>
          <div className="modal" ref={modalRef} role="alertdialog" aria-modal="true" aria-labelledby="sure-title" aria-describedby="sure-text">
            <img src="/sellos/endeudado.webp" alt="" width="160" height="160" />
            <h2 id="sure-title">¿De veritas, de veritas?</h2>
            <p id="sure-text">Este borrado no podrá deshacerse de ninguna manera.</p>
            <Choice primary label="No, mejor no" onClick={() => setSure(false)} />
            <Choice danger label="Sí, borrar todo" onClick={() => { setSure(false); onDeleteProject(); }} />
          </div>
        </div>
      ) : null}
      <Volver onClick={() => onView({ id: 'more' })} />
    </section>
  );
}
