import type { ReactElement, ReactNode } from 'react';
import { Children, cloneElement, isValidElement, useEffect, useId, useRef, useState } from 'react';
import type { Kind } from './model';
import { Wordmark } from './brand';
import { emojiIconUrl, iconUrl } from './iconos';
import { emblemOf } from './emblems';
import { EmblemMark } from './EmblemMark';
import { fmtTel } from './payers';
import { hideNumbers, maskTel, showNumbers, useNumbersShown } from './reveal';
import type { Vista } from './vista';
import { getA11y, speak, stopSpeak, unlockSpeak, updateA11y, useA11y } from './a11y';
import { guionActual } from './guion';

export function Icon({ children }: { children: ReactNode }) {
  return (
    <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

export const IcoDownload = () => <Icon><path d="M12 4v10M7.5 10l4.5 4.5 4.5-4.5M5 19h14" /></Icon>;
export const IcoDice = () => <Icon><rect x="4" y="4" width="16" height="16" rx="3" /><circle cx="9" cy="9" r="1" /><circle cx="15" cy="15" r="1" /><circle cx="15" cy="9" r="1" /><circle cx="9" cy="15" r="1" /></Icon>;
export const IcoCheck = () => <Icon><path d="M5 12.5l4.2 4.2L19 7.5" /></Icon>;
export const IcoClock = () => <Icon><circle cx="12" cy="12" r="8" /><path d="M12 8v4.5l3 2" /></Icon>;
export const IcoRing = () => <Icon><circle cx="12" cy="12" r="8" /></Icon>;
export const IcoAlert = () => <Icon><path d="M12 4l9 16H3z" /><path d="M12 10v4M12 17.2v.2" /></Icon>;
export const IcoCash = () => <Icon><rect x="2.5" y="6" width="19" height="12" rx="2" /><circle cx="12" cy="12" r="2.4" /></Icon>;
export const IcoPeople = () => <Icon><circle cx="9" cy="9" r="3" /><path d="M3.5 19c.6-3 2.6-4.5 5.5-4.5s4.9 1.5 5.5 4.5" /><circle cx="17" cy="9.5" r="2.2" /><path d="M16 14.6c2.2.3 3.6 1.4 4.3 3.4" /></Icon>;
export const IcoBank = () => <Icon><path d="M4 10h16M6 10v7M10 10v7M14 10v7M18 10v7M3 17h18M4 10l8-5 8 5" /></Icon>;
export const IcoPhone = () => <Icon><rect x="7" y="3" width="10" height="18" rx="2" /><path d="M11 18h2" /></Icon>;
export const IcoQr = () => (
  <Icon>
    <rect x="4" y="4" width="6" height="6" />
    <rect x="14" y="4" width="6" height="6" />
    <rect x="4" y="14" width="6" height="6" />
    <path d="M14 14h2v2h-2zM18 14v6h-4M14 18h2" />
  </Icon>
);
export const IcoKey = () => <Icon><circle cx="8" cy="12" r="4" /><path d="M12 12h9M18 12v3.5M21 12v2.5" /></Icon>;
export const IcoHome = () => <Icon><path d="M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-6h4v6" /></Icon>;
export const IcoBack = () => <Icon><path d="M15 5l-7 7 7 7" /></Icon>;
export const IcoOut = () => <Icon><path d="M10 5H6v14h4M10 12h9M16 8l4 4-4 4" /></Icon>;
export const IcoEye = () => <Icon><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z" /><circle cx="12" cy="12" r="2.5" /></Icon>;
/** Silueta en el color del botón (blanco sobre oscuro, tinta sobre lima). */
function Mark({ children }: { children: ReactNode }) {
  return <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">{children}</svg>;
}

/** Flecha circular hacia atrás: «Escuchar» vuelve a leer la pantalla. */
export const IcoRepeat = () => (
  <Mark>
    <path d="M15.2 6.2A6.2 6.2 0 1 0 16.4 15" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
    <path d="M7.6 4.2 13.2 7.1 8.2 9.6z" fill="currentColor" />
  </Mark>
);

/** Perfil hablando. Apagado: la boca queda tachada, sin ondas. */
export const IcoVoice = ({ muted = false }: { muted?: boolean }) => (
  <Mark>
    <path fill="currentColor" d="M3 17.5c1.2-2.4 2.2-3.4 3.6-4-1.6-1-2.6-2.6-2.6-4.6C4 5.6 6.4 3.2 9.4 3.2c2.2 0 4 1.2 4.8 3 .6.2 1.2.8 1.1 1.5 0 .7-.7 1.2-1.4 1.2.5.6.8 1.4.7 2.2-.2 1.4-1.4 2.4-2.8 2.6 1 1.2 2 2.8 1.6 4.6H8.6c.4-1.4 0-2.6-.8-3.4C6.2 16.8 4.2 17.2 3 17.5z" />
    {muted
      ? <path d="M15.6 7.2 21.2 14.4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      : <path d="M16.5 8.6c1.1 1.3 1.1 3.4 0 4.8M18.6 6.8c1.9 2.2 1.9 6.2 0 8.6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />}
  </Mark>
);

const KIND_ICON = { paid: IcoCheck, wait: IcoClock, due: IcoRing, bad: IcoAlert };

export function Status({ kind, children }: { kind: Kind; children: ReactNode }) {
  const Mark = KIND_ICON[kind];
  return <span className={`st st-${kind}`}><Mark /><span>{children}</span></span>;
}

/**
 * El interruptor de la vista guiada (internamente «simplificada»): un botón con role="switch", así que
 * funciona con teclado y anuncia su estado. El mismo componente y el mismo
 * estado en el inicio del proyecto y en «Tus proyectos».
 */
export function VistaSwitch({ vista, onVista }: { vista: Vista; onVista: (next: Vista) => void }) {
  const simple = vista === 'simplificada';
  return (
    <button type="button" className="choice" role="switch" aria-checked={simple} onClick={() => onVista(simple ? 'completa' : 'simplificada')}>
      <IcoEye />
      <span className="choice-text">
        <span className="choice-label">Vista guiada · {simple ? 'Activada' : 'Apagada'}</span>
        <small>Letra y botones grandes, un paso a la vez. Para adultos mayores o si prefieres menos opciones.</small>
      </span>
    </button>
  );
}

/** Mientras alguien configura con ayuda en la vista completa: un camino claro de regreso a la vista guiada. */
export function AyudaBanner({ onFin }: { onFin: () => void }) {
  return (
    <section className="stack">
      <p className="overline">Configurando con ayuda</p>
      <Choice primary mark="✅" label="Ya terminamos" hint="Volver a la vista guiada" onClick={onFin} />
    </section>
  );
}

/** An emoji with a picture in the icon set shows the picture; a project icon passes its own picture. Hidden from screen readers. */
export function Glyph({ g, img, className }: { g: string; img?: string; className?: string }) {
  const url = img ? iconUrl(img) : emojiIconUrl(g);
  return url
    ? <img className={className ? `ico-img ${className}` : 'ico-img'} src={url} alt="" aria-hidden="true" width="40" height="40" loading="lazy" />
    : <span className={className ? `ico-emoji ${className}` : 'ico-emoji'} aria-hidden="true">{g}</span>;
}

export function Choice({
  primary, danger, attention, icon, mark, label, hint, onClick, type = 'button', disabled,
}: {
  primary?: boolean;
  danger?: boolean;
  /** Something is waiting for the collector: yellow fill, dashed border and a bell, never color alone. */
  attention?: boolean;
  icon?: ReactNode;
  /** One familiar emoji for a key action. Replaces the line icon so the button does not show both. Hidden from screen readers. */
  mark?: string;
  label: string;
  hint?: string;
  onClick?: () => void;
  type?: 'button' | 'submit';
  /** Greyed out and unpressable until the form is complete (see `.choice:disabled`). */
  disabled?: boolean;
}) {
  const cls = primary ? 'choice primary' : danger ? 'choice danger' : attention ? 'choice attention' : 'choice';
  return (
    <button type={type} className={cls} onClick={onClick} disabled={disabled}>
      {mark ? <Glyph g={mark} /> : icon}
      <span className="choice-text">
        <span className="choice-label">{label}</span>
        {hint ? <small>{hint}</small> : null}
      </span>
    </button>
  );
}

/**
 * One labelled field. The label is linked to the control with `for`/`id`, and the hint and the
 * error are linked with `aria-describedby`; an error also marks the control `aria-invalid`.
 * `after` is shown beside the control (a show/hide password button, for example). Only a real
 * control (input, select, textarea) gets the id and the aria attributes; anything else renders
 * as it is, with a plain label above it.
 */
export function Field({ label, hint, error, describedBy, after, children }: {
  label: string;
  hint?: string;
  error?: string;
  /** Ids of other text that describes the field (a requirements list, for example). */
  describedBy?: string;
  /** Shown beside the control. */
  after?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  const first = Children.toArray(children).find(isValidElement) as ReactElement<{ id?: string }> | undefined;
  const controlId = first?.props.id ?? id;
  const isControl = first !== undefined && (first.type === 'input' || first.type === 'select' || first.type === 'textarea');
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const described = [hintId, errorId, describedBy].filter(Boolean).join(' ') || undefined;
  const control = Children.map(children, (child) => {
    if (!isValidElement(child) || !isControl) return child;
    const props = child.props as { 'aria-describedby'?: string; 'aria-invalid'?: boolean };
    return cloneElement(child as ReactElement<{ id?: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }>, {
      id: controlId,
      'aria-describedby': [props['aria-describedby'], described].filter(Boolean).join(' ') || undefined,
      'aria-invalid': error ? true : props['aria-invalid'],
    });
  });
  const row = after ? <div className="field-row">{control}{after}</div> : control;
  return (
    <div className="field">
      {isControl ? <label htmlFor={controlId}>{label}</label> : <span>{label}</span>}
      {row}
      {hint ? <p className="hint" id={hintId}>{hint}</p> : null}
      {error ? <p className="field-error" id={errorId} role="alert">{error}</p> : null}
    </div>
  );
}

/** Small uppercase label above a screen title. The heading text itself stays the same. */
export function Title({ kicker, children, className }: { kicker: string; children: ReactNode; className?: string }) {
  return (
    <div className="screen-head">
      <p className="overline">{kicker}</p>
      <h1 className={className}>{children}</h1>
    </div>
  );
}

/** A phone number: only its last 4 digits until the organizer taps «Mostrar los números». */
export function Tel({ tel }: { tel: string }) {
  const shown = useNumbersShown();
  return <>{shown ? fmtTel(tel) : maskTel(tel)}</>;
}

/** Shows the numbers for 30 seconds, or hides them right away. */
export function RevealNumbers() {
  const shown = useNumbersShown();
  return (
    <button type="button" className="link-btn" onClick={() => (shown ? hideNumbers() : showNumbers())}>
      {shown ? 'Ocultar los números' : 'Mostrar los números (30 segundos)'}
    </button>
  );
}

export function Alert({ children }: { children: ReactNode }) {
  // tabIndex -1: not in the Tab order, but focusable from code, so a form error can move the
  // focus to it (see App: the first error after an invalid submit).
  return <div className="alert" role="alert" tabIndex={-1}><IcoAlert /><span>{children}</span></div>;
}

/** "Salir" always asks first: signing out by accident locks the person out until they sign back in. */
export function SignOut({ signOut }: { signOut: () => void }) {
  const [asking, setAsking] = useState(false);
  if (asking) {
    return (
      <div className="stack">
        <Alert>Sales de tu cuenta. Tus vaquitas, personas y cobros quedan guardados; para entrar otra vez necesitarás tu correo y tu contraseña.</Alert>
        <Choice danger icon={<IcoOut />} label="Sí, salir" onClick={signOut} />
        <Choice label="No, quedarme" onClick={() => setAsking(false)} />
      </div>
    );
  }
  return <Choice icon={<IcoOut />} label="Salir" onClick={() => setAsking(true)} />;
}

export function Shell({ canBack, onBack, onHome, onCharge, onHelp, note, bar, children }: {
  canBack: boolean; onBack: () => void;
  /** Shortcuts of the bottom bar; absent = that button is not shown on this screen. */
  onHome?: () => void; onCharge?: () => void;
  /** Help: opens the guide again. In the header (not the dock) so it is always visible: the dock is conditional. */
  onHelp?: () => void;
  note?: string;
  /** Inside a project: replaces the app's logo with the project's bar. */
  bar?: ReactNode;
  children: ReactNode;
}) {
  // "Escuchar" y "Activar voz" / "Apagar voz" viven en la cabecera, junto al botón "?".
  // En pantallas angostas son solo ícono (el texto sigue en aria-label y title) para no tapar el nombre.
  const voiceOn = useA11y().voice;
  const voiceLabel = voiceOn ? 'Apagar voz' : 'Activar voz';
  // "Escuchar" repite la pantalla actual. No enciende la guía. La llamada a speak queda
  // dentro del tap: iPhone lo exige.
  const listen = () => { speak(guionActual()); };
  const toggleVoice = () => {
    if (voiceOn) {
      updateA11y({ voice: false });
      stopSpeak();
      return;
    }
    updateA11y({ voice: true });
    speak(guionActual()); // dentro del tap: iPhone solo arranca la voz desde un tap
  };
  useEffect(() => {
    // Un tap con la guía encendida deja que iPhone siga hablando en la siguiente pantalla.
    const unlock = () => { if (getA11y().voice) unlockSpeak(); };
    document.addEventListener('pointerup', unlock);
    return () => document.removeEventListener('pointerup', unlock);
  }, []);
  return (
    <div className="app">
      <header className="top">
        {bar ?? <Wordmark />}
        <div className="top-actions">
          <button type="button" className="top-btn" onClick={listen} aria-label="Escuchar" title="Escuchar">
            <IcoRepeat />
            <span className="top-btn-label">Escuchar</span>
          </button>
          <button type="button" className={voiceOn ? 'top-btn is-on' : 'top-btn'} role="switch" aria-checked={voiceOn} aria-label={voiceLabel} title={voiceLabel} onClick={toggleVoice}>
            <IcoVoice muted={!voiceOn} />
            <span className="top-btn-label">{voiceLabel}</span>
          </button>
          {onHelp ? (
            <button type="button" className="top-btn help-btn" onClick={onHelp} aria-label="Ayuda: ver la guía" title="Ayuda: ver la guía">
              ?
            </button>
          ) : null}
        </div>
      </header>
      <main className="panel">
        {note ? <p className="note" role="status"><IcoCheck /><span>{note}</span></p> : null}
        {children}
      </main>
      {canBack || onHome || onCharge ? (
        <nav className="dock" aria-label="Atajos">
          {canBack ? (
            <button type="button" className="dock-btn" onClick={onBack}>
              <IcoBack />
              <span>Atrás</span>
            </button>
          ) : null}
          {onHome ? (
            <button type="button" className="dock-btn" onClick={onHome}>
              <IcoHome />
              <span>Inicio</span>
            </button>
          ) : null}
          {onCharge ? (
            <button type="button" className="dock-btn main" onClick={onCharge}>
              <IcoCash />
              <span>Cobrar</span>
            </button>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}

/**
 * Keeps a half-filled form from being lost by a tap on the bottom bar. Any typing or picking marks the screen as
 * touched; `guard` then asks before leaving. The form stays mounted (hidden) so "Seguir aquí" gives it back intact.
 * `resetKey` changes on every new screen (saving goes to another screen, so nothing is asked after saving).
 */
export function useLeaveGuard(resetKey: unknown) {
  const touched = useRef(false);
  const [pending, setPending] = useState<null | (() => void)>(null);
  useEffect(() => { touched.current = false; setPending(null); }, [resetKey]);
  return {
    asking: !!pending,
    touch: () => { touched.current = true; },
    guard: (leave: () => void) => { if (touched.current) setPending(() => leave); else leave(); },
    stay: () => setPending(null),
    leave: () => { const go = pending; touched.current = false; setPending(null); go?.(); },
  };
}

export function LeaveGuard({ guard, children }: { guard: ReturnType<typeof useLeaveGuard>; children: ReactNode }) {
  return (
    <>
      {guard.asking ? (
        <section className="stack">
          <h1>¿Salir sin guardar?</h1>
          <Alert>Se borra lo que escribiste.</Alert>
          <Choice primary label="Seguir aquí" onClick={guard.stay} />
          <Choice danger label="Salir sin guardar" onClick={guard.leave} />
        </section>
      ) : null}
      <div hidden={guard.asking} onInput={(e) => { if (!(e.target as HTMLElement).closest('[data-noguard]')) guard.touch(); }} onChange={(e) => { if (!(e.target as HTMLElement).closest('[data-noguard]')) guard.touch(); }}>{children}</div>
    </>
  );
}

export function Result({ kind, title, text, tech }: { kind: 'paid' | 'bad'; title: string; text: string; tech?: string }) {
  return (
    <div className="result">
      <p className="overline">{kind === 'paid' ? 'Listo' : 'Aviso'}</p>
      <div className={kind === 'paid' ? 'seal ok' : 'seal bad'}>{kind === 'paid' ? <IcoCheck /> : <IcoAlert />}</div>
      <h1>{title}</h1>
      <p>{text}</p>
      {tech ? <p className="tech">Detalle para quien te ayuda: {tech}</p> : null}
    </div>
  );
}

/** The picture that identifies a person: their photo (with consent), else their chosen picture, else the initial. */
export function Avatar({ person, name }: { person?: { name?: string; emblem?: string | null; photo?: string | null }; name?: string }) {
  const label = person?.name ?? name ?? '';
  if (person?.photo) return <img className="avatar" alt="" src={person.photo} />;
  const e = emblemOf(person?.emblem);
  if (e) return e.art ? <EmblemMark emblem={e} className="avatar" /> : <span className="avatar" aria-hidden="true">{e.glyph}</span>;
  return <span className="avatar initial" aria-hidden="true">{label.trim().charAt(0).toUpperCase()}</span>;
}

/** Big name line with the picture beside it. */
export function WhoLine({ name, person }: { name: string; person?: { emblem?: string | null; photo?: string | null } }) {
  return (
    <p className="who-line who-with">
      <Avatar person={{ ...person, name }} />
      <span>{name}</span>
    </p>
  );
}
