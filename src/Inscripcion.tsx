// Public signup page: opens from the QR, no account. It only REGISTERS the person; the collector approves later.
// Four steps: name, picture that identifies them (own photo with consent, or one from a bank), WhatsApp numbers
// (their own, and whoever helps pay with name and relation: person 1 required, 2 and 3 optional), review,
// choose where codes go, and confirm. The picture and "how do you pay" pieces are shared with the collector's
// "add person" flow (see pickers.tsx), so both ask the same things in the same way.
import { useEffect, useState, type FormEvent } from 'react';
import { emblemOf } from './emblems';
import { EmblemMark } from './EmblemMark';
import { Character } from './brand';
import { money, type Helper } from './model';
import { pesos, todayMx } from './vaquita';
import { cycleEnd, type Plan } from './plans';
import { firstMonth } from './group';
import { monthName } from './model';
import { digits, fmtTel, payProblem, type PayMode } from './payers';
import { PayersFields, PictureStep, SendToChoice, Steps, usePayers, usePicture } from './pickers';
import { LegalLinks, LegalView, type LegalDoc } from './LegalLinks';
import { shareLink } from './links';
import { personalLink } from './groupLink';
import { Alert, Choice, Field, IcoCheck, IcoClock, IcoPeople, IcoPhone, IcoAlert, Shell, Title } from './ui';

/** What the project charges, as the signup page receives it. */
type PublicPlan = { concept: string; amount: number; kind: 'ONCE' | 'MONTHLY'; months: number | null; start: string | null; dueDay?: number | null; voluntary?: boolean };
/** Right after joining: the first thing the person can pay, and the link to do it now. */
type PayNow = { token: string; base: string | null; who: string; what: string; amount: number; voluntary: boolean };

type Info = { status: 'open' | 'closed' | 'limit' | 'error'; name?: string; holdDays?: number | null; joined?: string[]; joinedCount?: number; full?: boolean; detail?: string; taken?: string[]; plans?: PublicPlan[]; vaquita?: { name: string; each: number; equation: string; schedule: string; mode: string; total?: number | null; until?: string | null; untilLabel?: string | null } | null };
type Done = 'registered' | 'waitlist' | 'already' | 'closed' | 'limit' | 'invalid' | 'error';

const cycleWords = (p: PublicPlan) => {
  const end = cycleEnd({ id: '', kind: 'MONTHLY', concept: '', amount: 1, accountId: '', start: p.start ?? '', months: p.months ?? 0 });
  return `Cada mes, de ${monthName(p.start ?? '').toLowerCase()} a ${monthName(end).toLowerCase()} ${end.slice(0, 4)}. Se paga el día ${p.dueDay}.`;
};

/** The costs, one line each, before asking how the person will pay. */
function Costs({ plans }: { plans: PublicPlan[] }) {
  return (
    <div className="costs" role="group" aria-label="Lo que se paga">
      {plans.map((p) => (
        <p key={p.concept} className="cost-row">
          <strong>{p.voluntary ? `${p.concept} sugerida: ${money(p.amount)}` : `${p.concept}: ${money(p.amount)}`}</strong>
          <span>{p.kind === 'ONCE' ? 'Una sola vez' : p.dueDay && p.start && p.months ? cycleWords(p) : p.months ? `Cada mes, ${p.months} meses` : 'Cada mes'}{p.voluntary ? ' Aportas la cantidad que quieras; la escribes al pagar.' : ''}</span>
        </p>
      ))}
    </div>
  );
}

/** Para qué se usa el WhatsApp, junto al campo donde se pide. */
function PhoneNote({ onLegal }: { onLegal: (doc: LegalDoc) => void }) {
  return (
    <>
      <p className="hint">En tu WhatsApp recibes tus recordatorios y comprobantes. Si ese número no tiene CoDi, elige abajo «Desde otro número con CoDi».</p>
      <LegalLinks onOpen={onLegal} />
    </>
  );
}

export default function Inscripcion({ token, registerUrl, shareUrl = '', initial }: {
  token: string;
  registerUrl: string;
  /** The share function's own address: the long form of the payment link, for when the app has no short links. */
  shareUrl?: string;
  /** Only for the demo harness (screenshots): start on a given step with sample values. */
  initial?: { pay?: 'self' | 'helper'; step: number; name?: string; tel?: string; helpers?: Helper[]; emblem?: string; pic?: 'menu' | 'pick' };
}) {
  const [info, setInfo] = useState<Info | null>(null);
  const [step, setStep] = useState(initial?.step ?? 1);
  const [name, setName] = useState(initial?.name ?? '');
  const [tel, setTel] = useState(initial?.tel ?? '');
  const [consent, setConsent] = useState(false);
  const [accept, setAccept] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Los documentos legales se abren aquí mismo: esta página no tiene cuenta ni menú, y lo escrito no se pierde.
  const [legal, setLegal] = useState<LegalDoc | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [payNow, setPayNow] = useState<PayNow | null>(null);
  const [payWhy, setPayWhy] = useState('');
  const [detail, setDetail] = useState(''); // technical reason from the server, shown small so a failure can be diagnosed

  const picture = usePicture(info?.taken ?? [], setError, { emblem: initial?.emblem, pic: initial?.pic });
  const pay = usePayers({ mode: initial?.pay as PayMode | undefined, helpers: initial?.helpers });
  // Quien se apunta recibe sus avisos en su WhatsApp, salvo que elija el otro número: ese puede servir solo para CoDi.
  const payers = { ...pay, sendTel: (own: string) => (pay.sendTo ? pay.sendTel(own) : own) };
  const sendTel = payers.sendTel(digits(tel));

  // A group with a monthly fee: whoever joins once it started pays from the next month, unless they ask for this one.
  const [startNow, setStartNow] = useState(false);
  const found = info?.plans?.find((p) => p.kind === 'MONTHLY' && p.dueDay && p.start && p.months);
  const fee: Plan | null = found ? { id: 'mes', kind: 'MONTHLY', concept: found.concept, amount: found.amount, accountId: '', start: found.start as string, months: found.months as number, dueDay: found.dueDay as number } : null;
  const today = todayMx(Date.now());
  const later = fee ? firstMonth(fee, today) : '';
  const current = fee ? firstMonth(fee, today, true) : '';

  // A vaquita signup offers a few free characters to choose from, the first time it shows.
  useEffect(() => {
    if (info?.vaquita && !picture.emblem && !picture.offered.length) picture.offer(info.taken ?? []);
  }, [info]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadInfo = () =>
    fetch(`${registerUrl}?token=${encodeURIComponent(token)}`)
      .then((r) => r.json() as Promise<Info>)
      .catch((): Info => ({ status: 'error' }));

  useEffect(() => {
    if (!registerUrl) { setInfo({ status: 'error' }); return; }
    void loadInfo().then((i) => {
      setInfo(i);
      if (initial?.pic === 'pick') picture.offer(i.taken ?? []);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, registerUrl]);

  function next(e?: FormEvent) {
    e?.preventDefault();
    setError('');
    if (step === 1) {
      if (name.trim().length < 2) { setError('Escribe tu nombre.'); return; }
    } else if (step === 3) {
      if (digits(tel).length !== 10) { setError('Tu WhatsApp debe tener 10 números, sin espacios ni guiones.'); return; }
      const problem = payProblem(pay.mode, pay.helpers, 'self');
      if (problem) { setError(problem); return; }
    }
    setStep((s) => s + 1);
  }

  async function send() {
    if (!info?.vaquita && !consent) { setError('Marca la casilla para poder enviar.'); return; }
    setBusy(true);
    setError('');
    try {
      const r = await fetch(registerUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          token, name: name.trim(), tel: digits(tel), helpers: pay.clean, sendTo: sendTel, consent: true, accept: info?.vaquita ? accept : undefined, startNow: fee ? startNow : undefined,
          ...(picture.photo ? { photo: picture.photo, photoConsent: true } : { emblem: picture.emblem }),
        }),
      });
      const j = (await r.json()) as { status?: Done | 'taken'; detail?: string; pay?: PayNow; payWhy?: string };
      setDetail(j.detail ?? '');
      setPayNow(j.pay ?? null);
      setPayWhy(j.payWhy ?? '');
      if (j.status === 'taken') {
        // Someone chose that picture a moment ago: refresh what is free and ask again.
        const fresh = await loadInfo();
        setInfo(fresh);
        picture.setEmblem('');
        picture.setPic('pick');
        picture.offer(fresh.taken ?? []);
        setStep(2);
        setError('Ese personaje ya lo eligió otra persona. Elige otro.');
        return;
      }
      setDone((j.status as Done | undefined) ?? 'error');
    } catch (e) {
      setDetail(`sin respuesta (${(e as Error).message})`);
      setDone('error');
    } finally {
      setBusy(false);
    }
  }

  const back = () => {
    setError('');
    if (step === 2 && picture.pic !== 'menu') { picture.setPic('menu'); return; }
    setStep((s) => Math.max(1, s - 1));
  };
  const again = () => { setDone(null); setError(''); };

  if (!info) {
    return (
      <Shell canBack={false} onBack={() => {}}>
        <section className="stack"><h1>Un momento…</h1><p className="lead">Estamos abriendo la inscripción.</p></section>
      </Shell>
    );
  }

  if (info.status === 'closed' || done === 'closed') {
    return (
      <Shell canBack={false} onBack={() => {}}>
        <section className="stack">
          <div className="result"><div className="seal bad"><IcoAlert /></div><h1>Inscripciones cerradas</h1><p>Por ahora no se reciben inscripciones. Pregunta a quien organiza.</p></div>
        </section>
      </Shell>
    );
  }

  if (info.status === 'limit' || done === 'limit') {
    return (
      <Shell canBack={false} onBack={() => {}}>
        <section className="stack">
          <div className="result"><div className="seal bad"><IcoClock /></div><h1>Intenta más tarde</h1><p>Hubo muchos intentos. Vuelve a probar en un rato.</p></div>
        </section>
      </Shell>
    );
  }

  if (done === 'registered' || done === 'waitlist' || done === 'already') {
    const title = done === 'already' ? 'Ya te habías apuntado' : done === 'waitlist' ? 'Estás en la lista de espera' : 'Listo, te anotamos';
    const text =
      done === 'already' ? (info.vaquita?.until ? `Ese número de WhatsApp ya se había registrado antes, así que no lo anotamos otra vez. La lista cierra el ${info.vaquita.untilLabel}. Cuando cierre, abre el enlace del grupo y toca tu nombre para ver cuánto te toca.` : 'Ese número de WhatsApp ya se había registrado antes, así que no lo anotamos otra vez.')
      : done === 'waitlist' ? 'El taller está lleno. Si se libera un lugar, te avisará quien da el taller.'
      : info.vaquita?.until ? `¡Ya te apuntaste! La lista cierra el ${info.vaquita.untilLabel}. Cuando cierre, abre el enlace que te mandó quien organiza y toca tu nombre para ver cuánto te toca y cómo pagar.`
      : '¡Ya te apuntaste! Quien organiza puede cobrarte.';
    return (
      <Shell canBack={false} onBack={() => {}}>
        <section className="stack">
          {info.vaquita ? <Character name="vaquita" /> : null}
          <div className="result"><div className="seal ok"><IcoCheck /></div><h1>{title}</h1><p>{text}</p></div>
          {done === 'registered' && payNow ? (
            <div className="stack">
              <p className="lead">
                {payNow.voluntary
                  ? `Para asegurar tu lugar, haz tu primera aportación. Lo sugerido es ${money(payNow.amount)}, pero tú decides cuánto.`
                  : `Para asegurar tu lugar, paga ahora: ${payNow.what}, ${money(payNow.amount)}.`}
              </p>
              {info.holdDays ? <p className="hint">Tu lugar queda apartado {info.holdDays} {info.holdDays === 1 ? 'día' : 'días'}. Si no pagas en ese tiempo, puede liberarse.</p> : null}
              <a className="choice primary" href={personalLink(shareLink({ short: !!payNow.base, origin: payNow.base ?? '', shareUrl, token: payNow.token }), payNow.who)}><IcoPhone /><span className="choice-text"><span className="choice-label">{payNow.voluntary ? 'Elegir cuánto aportar y pagar' : 'Pagar ahora'}</span></span></a>
              <p className="hint">Si prefieres, paga después desde el enlace que te mande quien organiza.</p>
            </div>
          ) : null}
          {done === 'registered' && !payNow && payWhy === 'sin-enlace' ? <p className="hint">Todavía no hay enlace para pagar desde aquí. Pídele a quien organiza que te mande el tuyo.</p> : null}
        </section>
      </Shell>
    );
  }

  if (done === 'invalid' || done === 'error' || info.status === 'error') {
    return (
      <Shell canBack={false} onBack={() => {}}>
        <section className="stack">
          <div className="result"><div className="seal bad"><IcoAlert /></div><h1>No se pudo</h1><p>Revisa tus datos e inténtalo de nuevo.</p>{detail || info.detail ? <p className="hint">Detalle: {detail || info.detail}</p> : null}</div>
          <Choice primary mark="🔄" label="Intentar de nuevo" onClick={() => { setStep(1); again(); }} />
        </section>
      </Shell>
    );
  }

  if (legal) {
    return (
      <Shell canBack onBack={() => setLegal(null)}>
        <LegalView doc={legal} />
      </Shell>
    );
  }

  if (info.vaquita) {
    const v = info.vaquita;
    const sendJoin = (e: FormEvent) => {
      e.preventDefault();
      if (name.trim().length < 2) { setError('Escribe tu nombre.'); return; }
      if (digits(tel).length !== 10) { setError('Tu WhatsApp debe tener 10 números, sin espacios ni guiones.'); return; }
      if (!picture.emblem) { setError('Elige tu personaje.'); return; }
      const problem = payProblem(pay.mode || 'self', pay.helpers, 'self');
      if (problem) { setError(problem); return; }
      if (!accept) { setError('Marca la casilla para aceptar el monto y cómo se paga.'); return; }
      void send();
    };
    return (
      <Shell canBack={false} onBack={() => {}}>
        <form className="stack" onSubmit={sendJoin}>
          <Character name="vaquita" />
          <p className="overline">Únete</p>
          <h1>{v.name}</h1>
          {v.until && !v.total ? (
            <>
              <p className="lead">Cuota por persona</p>
              <p className="amount">{pesos(v.each)}</p>
              <p className="lead">{v.mode === 'TANDA' ? `${v.schedule}. ` : ''}La lista cierra el {v.untilLabel}.</p>
            </>
          ) : v.until ? (
            <>
              <p className="lead">Total a repartir</p>
              <p className="amount">{pesos(v.total ?? 0)}</p>
              <p className="lead">Se divide entre quienes se apunten. La lista cierra el {v.untilLabel}.</p>
            </>
          ) : (
            <>
              {v.equation ? <p className="eq">{v.equation}</p> : null}
              <p className="amount">{pesos(v.each)}</p>
              <p className="lead">{v.schedule}</p>
            </>
          )}
          {info.joined?.length ? (
            <div className="linkbox">
              <p><strong>Ya se apuntaron ({info.joined.length}):</strong></p>
              <ul className="joined">{info.joined.map((n, i) => <li key={`${i}-${n}`}>{n}</li>)}</ul>
            </div>
          ) : info.joinedCount ? <p className="hint">Ya se {info.joinedCount === 1 ? 'apuntó 1 persona' : `apuntaron ${info.joinedCount} personas`}.</p>
          : <p className="hint">Todavía no se apunta nadie. Serás la primera persona.</p>}
          {error ? <Alert>{error}</Alert> : null}
          <Field label="Tu nombre"><input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required /></Field>
          <h2 className="ask">Elige tu personaje</h2>
          <p className="hint">Es tu identificador en la lista y en tu llavero. Nadie más tendrá el mismo.</p>
          {picture.offered.length ? (
            <div className="emblems">
              {picture.offered.map((e) => (
                <button key={e.id} type="button" className={`emblem-btn${picture.emblem === e.id ? ' on' : ''}`} aria-pressed={picture.emblem === e.id} onClick={() => { picture.setEmblem(e.id); setError(''); }}>
                  <EmblemMark emblem={e} className="emblem-big" />
                  <span>{e.name}</span>
                </button>
              ))}
            </div>
          ) : <p className="hint">Ya no quedan personajes libres; te asignaremos uno.</p>}
          {picture.offered.length ? <Choice icon={<IcoClock />} label="Ver otros" onClick={() => { picture.setEmblem(''); picture.offer(info?.taken ?? []); }} /> : null}
          <Field label="Tu WhatsApp (10 números)"><input value={tel} onChange={(e) => setTel(e.target.value)} inputMode="numeric" autoComplete="tel" required /></Field>
          <PhoneNote onLegal={setLegal} />
          {/* Aquí todo va en una pantalla: sin tocar nada, se paga desde el WhatsApp. */}
          <PayersFields p={{ ...pay, mode: pay.mode || 'self' }} who="self" />
          {pay.clean.length ? <SendToChoice p={payers} own={digits(tel)} who="self" /> : null}
          <label className="check">
            <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
            <span>{v.until && !v.total ? `Quiero apuntarme. Pagaré ${pesos(v.each)}${v.mode === 'TANDA' ? ' en cada pago' : ''} cuando cierre la lista.` : v.until ? 'Quiero apuntarme. Pagaré mi parte cuando cierre la lista y sepa cuánto me toca.' : `Acepto unirme y pagar ${pesos(v.each)}. ${v.schedule}.`}</span>
          </label>
          <Choice primary type="submit" label={busy ? 'Un momento…' : v.until ? 'Apuntarme' : 'Confirmar'} />
        </form>
      </Shell>
    );
  }

  return (
    <Shell canBack={step > 1} onBack={back}>
      <section className="stack">
        <Steps n={step} />
        {info.name ? <p className="who-line">{info.name}</p> : null}
        {info.full && step === 1 ? <p className="note" role="status"><IcoAlert /><span>El taller está lleno. Te anotamos en lista de espera.</span></p> : null}
        {error ? <Alert>{error}</Alert> : null}

        {step === 1 ? (
          <form className="stack" onSubmit={next}>
            <Title kicker="Inscripción">¿Cómo te llamas?</Title>
            <Field label="Nombre completo"><input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required /></Field>
            <Choice primary type="submit" icon={<IcoPeople />} label="Siguiente" />
          </form>
        ) : null}

        {step === 2 ? <PictureStep p={picture} who="self" setError={setError} onChosen={() => setStep(3)} /> : null}

        {step === 3 ? (
          <form className="stack" onSubmit={next}>
            <h1>Tu WhatsApp</h1>
            <Field label="Tu WhatsApp (10 números)"><input value={tel} onChange={(e) => setTel(e.target.value)} inputMode="numeric" autoComplete="tel" required /></Field>
            <PhoneNote onLegal={setLegal} />

            {info.plans?.length ? <Costs plans={info.plans} /> : null}
            {fee && current !== later ? (
              <div className="stack" role="radiogroup" aria-label="Desde qué mes pagas">
                <label className="check"><input type="radio" name="start" checked={!startNow} onChange={() => setStartNow(false)} /><span>Empiezo a pagar en {monthName(later).toLowerCase()}</span></label>
                <label className="check"><input type="radio" name="start" checked={startNow} onChange={() => setStartNow(true)} /><span>{fee.voluntary ? `Empiezo este mes (${monthName(current).toLowerCase()})` : `Empiezo este mes (${monthName(current).toLowerCase()}) y lo pago completo`}</span></label>
              </div>
            ) : null}

            <PayersFields p={pay} who="self" />
            <Choice primary type="submit" icon={<IcoPhone />} label="Siguiente" />
          </form>
        ) : null}

        {step === 4 ? (
          <div className="stack">
            <h1>Revisa y confirma</h1>
            <div className="stat">
              <p><strong>Nombre:</strong> {name.trim()}</p>
              <p><strong>Tu imagen:</strong> {picture.photo ? 'tu foto' : `${emblemOf(picture.emblem)?.glyph ?? ''} ${emblemOf(picture.emblem)?.name ?? ''}`}</p>
              <p><strong>Tu WhatsApp:</strong> {fmtTel(digits(tel))}</p>
              {fee ? <p><strong>Primer mes:</strong> {monthName(startNow ? current : later)}</p> : null}
              <p><strong>Cómo pagas:</strong> {pay.clean.length ? 'desde otro número' : 'desde mi WhatsApp'}</p>
              {pay.clean.map((h) => (
                <p key={h.tel}><strong>Número con CoDi:</strong> {fmtTel(h.tel)}</p>
              ))}
            </div>
            {pay.clean.length ? <SendToChoice p={payers} own={digits(tel)} who="self" /> : null}
            <div className="consent">
              <h2 className="ask">Antes de enviar</h2>
              <label className="check">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                <span>Acepto que estos teléfonos se compartan con quien organiza.</span>
              </label>
            </div>
            <Choice primary mark="📝" label={busy ? 'Un momento…' : 'Enviar inscripción'} onClick={() => { void send(); }} />
          </div>
        ) : null}
      </section>
    </Shell>
  );
}
