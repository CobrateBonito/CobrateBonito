import { cashHistory, UNDO_WORDS, type UndoReason } from './payments';
import { useState, type FormEvent, type ReactNode } from 'react';
import {
  accountWords, chargeKind, chargeWords, money, monthName, pageOf, parseAmount, personWords, ready, thisMonth, CASH_ONLY,
  type Acc, type Chg, type Helper, type NewPerson, type Per, type Proj, type View,
} from './model';
import { waitStage, waitWords } from './accountCheck';
import { Alert, Avatar, WhoLine, Choice, Field, Glyph, IcoBank, IcoCash, IcoClock, IcoKey, IcoPeople, IcoPhone, IcoQr, Result, SignOut, Status, Title, Volver } from './ui';
import type { Vista } from './vista';
import ReceiptView from './Receipt';
import { helpersOf } from './payers';
import { destinations, dateTimeLabel, folioOf, maskClabe, payCardSvg, payPageText, payText, type Dest } from './comprobante';
import { PictureSend } from './Receipt';
import { Links as SentLinks } from './SentLinks';
import type { LinkRow } from './linkList.ts';
import { Access, DangerZone, EndProject, More, ReportView, Settings } from './screens2';
import { Security } from './Security';
import { PlacesHub, PlacesSettings, RegQr, SeatDetail, Seats } from './screens3';
import { duePlans, type Plan } from './plans';
import { GroupOwing } from './GroupOwing';
import { SampleButton } from './SampleButton';
import { groupPlan, startOf, owing } from './group';
import { todayMx } from './vaquita';
import { currentPeriodCharge } from './personalPay';
import { personalLink } from './groupLink';
import { projectIcon } from './projectIcons';
import { accountErrorWords, type Problem } from './problems';
import { AddPerson, type AddPersonInitial } from './AddPerson';
import { KeyTap, KeyringDetail, KeyringHelp, KeyringHub, Keyrings, KeyringWrite, type KeyAction } from './screensKeys';
import { ChargeTo, People, PersonData, PersonEditHelpers, PersonEditOwn, PersonEditPicture } from './screensPeople';
import { HelpView } from './HelpView';
import { PrivacyView } from './PrivacyView';
import { TermsView } from './TermsView';
import { LegalLinks } from './LegalLinks';
import { canCharge } from './places';
import { CASH_ENABLED } from './features';
import { GroupQr, JoinSelf, VaquitaBoard, VaquitaForm } from './vaquitaScreen';
import { canEditCharge, chargeLock, conceptLocked, paidWithOldCode, untilWords } from './chargeEdit';
import { Guia } from './Onboarding';

export type StageProps = {
  view: View;
  busy: boolean;
  formError: string;
  accounts: Acc[];
  people: Per[];
  charges: Chg[];
  project: Proj | null;
  signOut?: () => void;
  onView: (next: View) => void;
  onReset: (next: View) => void;
  onOpenPerson: (personId: string) => void;
  onAddPerson: (input: NewPerson) => void;
  /** Several people at once (from other vaquitas). */
  onAddMany: (list: NewPerson[]) => void;
  /** People signed up in other vaquitas and not in this one yet. */
  suggestions: Per[];
  /** NFC keychain of a person: make it, switch it off or on, new code for a replacement, or pick a drawing for the image. */
  onKey: (personId: string, action: KeyAction) => void;
  /** A screen with its own steps asks the bar's "Atrás" to go back inside it first (returns true when it did). */
  onInterceptBack: (fn: (() => boolean) | null) => void;
  /** Guía inicial (Punto 6): cambiar de paso sin apilar el historial, para que «Volver» regrese a donde se estaba. */
  onGuiaPaso: (paso: number, repaso?: boolean) => void;
  /** Guía inicial: «Empezar» tras elegir la experiencia (primer inicio). */
  onGuiaEmpezar: () => void;
  /** Guía inicial en repaso: «Volver» a la pantalla de antes. */
  onGuiaVolver: () => void;
  /** Only for the demo harness (screenshots). */
  addPersonInitial?: AddPersonInitial;
  onAddAccount: (input: { alias: string; legalName: string; clabe: string; entity: 'PERSON' | 'BUSINESS' }) => void;
  onCreateCharge: (personId: string, concept: string, amount: number, accountId: string, confirmsPlace: boolean) => void;
  /** Correct a charge that was not sent to pay yet (or whose code already expired). */
  onEditCharge: (chargeId: string, concept: string, amount: number) => void;
  onSaveProject: (input: { name: string; capacity: number; holdDays: number; plans: Plan[] }) => void;
  projects: Proj[];
  /** Cobrado este mes por proyecto, para la lista de proyectos. */
  totals?: Record<string, number>;
  onPickProject: (id: string) => void;
  onCreateProject: (input: { name: string; heads: number; mode: 'ONCE' | 'TANDA'; total?: number; each?: number; cadence?: 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY'; periods?: number; start?: string; signupHours?: number }) => void;
  /** A vaquita creation whose result could not be confirmed (timeout or unclear failure): the review card offers to check. */
  createPending?: boolean;
  /** Checks whether the pending vaquita was actually created. */
  onCheckCreate?: () => void;
  /** Creates a group with a monthly fee. The plans come without account: the app sets the active one. */
  onCreateGroup: (input: { name: string; capacity: number; plans: Plan[] }) => void;
  /** In a group, charge someone the current month too (they were going to start the next one). */
  onStartNow: (personId: string) => void;
  /** Closes an open signup: splits the total between whoever signed up and creates their charges. `force` closes before the time limit. */
  onCloseSignup: (force: boolean) => void;
  /** The organizer marks (or unmarks) their own share as paid, without CoDi. */
  onSelfPaid: (chargeId: string, paid: boolean) => void;
  onDeleteAccount: (id: string) => void;
  /** Stores a picture behind a link and returns the link (to send by WhatsApp). */
  onShareLink: (input: { kind: 'PAY' | 'RECEIPT' | 'GROUP'; title: string; description: string; image: string; projectId?: string }) => Promise<string>;
  /** The public link of this vaquita (made once, then reused). */
  onGroupLink: () => Promise<string>;
  /** Only for the test account: writes the example projects. */
  onLoadSample?: () => void;
  /** Sends one CoDi request after another. `progress` gets how many are done. */
  onRequestAll: (items: { chargeId: string; phone: string }[], progress: (done: number) => void) => Promise<{ sent: string[]; limited: boolean }>;
  onToggleOpen: () => void;
  /** Show or hide the names of those already joined on the public signup page. */
  onToggleNames: () => void;
  /** The payment codes, receipts and group pages already sent (no pictures: only what the list needs). */
  onListLinks: () => Promise<LinkRow[]>;
  /** Kills one sent link. Returns an error message, or '' when it worked. */
  onRevokeLink: (id: string) => Promise<string>;
  /** Hides the project from the main list (and closes its signup), or brings it back. */
  onArchive: (archive: boolean) => void;
  /** Deletes the open project with its people, charges and links. */
  onDeleteProject: () => void;
  /** Sends a code to the collector's email. Returns an error message, or '' when it went out. */
  onSendCode: () => Promise<string>;
  /** Checks the emailed code and, only if right, deletes all people and charges. Returns an error message or ''. */
  onWipe: (code: string) => Promise<string>;
  onRotateToken: () => void;
  onSeat: (personId: string, action: 'approve' | 'give' | 'extend' | 'release') => void;
  /** Asks Pey for a CoDi request on the phone. `phone` = which registered number gets it (default: the person's own). */
  onRequest: (chargeId: string, phone?: string) => void;
  /** Corrects the person's own name and WhatsApp (also on their charges). */
  /** Change the drawing or the photo of a person who has no keychain yet. */
  onSavePicture: (personId: string, input: { photo?: string; emblem?: string }) => void;
  onSaveOwn: (personId: string, input: { name: string; tel: string }) => void;
  /** Completes or corrects who helps the person pay, and where codes go by default. */
  onSaveHelpers: (personId: string, input: { helpers: Helper[]; sendTo: string; consentShared: boolean }) => void;
  onShowQr: (chargeId: string) => void;
  onCash: (chargeId: string) => void;
  onUndoCash: (chargeId: string, reason: UndoReason) => void;
  onSettleExtra: (chargeId: string) => void;
  onCheck: (chargeId: string) => void;
  onRegister: (accountId: string) => void;
  onRefresh: (accountId: string) => void;
  onRetry: () => void;
  /** Closes the error screen and stays on the screen where it happened. */
  onDismiss: () => void;
  problem: Problem | null;
  /** La vista actual (completa o simplificada) y el cambio desde el interruptor. */
  vista: Vista;
  /** Vista guiada sin alta completa: pasa al flujo completo para que alguien de confianza configure los proyectos. */
  onAyuda: (to: View) => void;
};

/** Qué falta armar, en el orden del flujo completo: cuenta, proyecto, personas. */
function destinoAyuda(accounts: Acc[], project: StageProps['project'], hasAccount: boolean): View {
  if (!project) return accounts.length ? { id: 'new-project' } : { id: 'add-account' };
  return hasAccount ? { id: 'add-person' } : { id: 'add-account' };
}

const busyLabel = 'Un momento…';

function findCharge(charges: Chg[], id: string) {
  return charges.find((c) => c.id === id);
}
function findPerson(people: Per[], id: string) {
  return people.find((p) => p.id === id);
}
function findAccount(accounts: Acc[], id: string) {
  return accounts.find((a) => a.id === id);
}

export function Stage(p: StageProps) {
  if (p.view.id === 'loading') {
    return (
      <section className="stack">
        <h1>Un momento…</h1>
        <p className="lead">Estamos leyendo tus cobros.</p>
        <Status kind="wait">Cargando</Status>
        {p.signOut ? <SignOut signOut={p.signOut} /> : null}
      </section>
    );
  }

  if (p.problem) {
    return (
      <section className="stack">
        <Result kind="bad" title={p.problem.title} text={p.problem.detail} tech={p.problem.tech} />
        <Choice primary mark="🔄" label={p.busy ? busyLabel : 'Intentar de nuevo'} onClick={p.onRetry} />
        <Volver hint="Para elegir otra forma de cobrar" onClick={p.onDismiss} />
      </section>
    );
  }

  const v = p.view;
  // What a keychain tap shows when it cannot open a charge: it must not depend on having chosen a project.
  if (v.id === 'key-tap') return <KeyTap {...p} kind={v.kind} personId={v.personId} />;
  // Creating a project must work with NO project yet (a brand new user), so it comes before the "no project" welcome.
  if (v.id === 'new-project') return <NewProject {...p} />;
  // Accounts belong to the person, not to a project: the first vaquita needs one before any project exists.
  if (v.id === 'add-account') return <AddAccount {...p} />;
  if (v.id === 'accounts') return <Accounts {...p} page={v.page} />;
  if (v.id === 'account') return <AccountStep {...p} account={findAccount(p.accounts, v.accountId)} />;
  if (v.id === 'vaquita') return <VaquitaBoard {...p} />;
  if (v.id === 'join-self') return <JoinSelf {...p} />;
  if (v.id === 'group') return <GroupQr {...p} />;
  if (v.id === 'owing') return <GroupOwing {...p} page={v.page} />;
  // La guía no necesita proyecto: un usuario nuevo no tiene ninguno todavía.
  if (v.id === 'guia') return <Guia paso={v.paso} repaso={v.repaso} onPaso={p.onGuiaPaso} onEmpezar={p.onGuiaEmpezar} onVolver={p.onGuiaVolver} onInterceptBack={p.onInterceptBack} />;
  // Settings of the account, not of a project: a brand new user has none yet, so these come before the welcome.
  if (v.id === 'settings') return <Settings {...p} />;
  if (v.id === 'help') return <HelpView onView={p.onView} />;
  if (v.id === 'privacy') return <PrivacyView />;
  if (v.id === 'terms') return <TermsView />;
  if (v.id === 'access') return <Access />;
  if (v.id === 'danger') return <DangerZone {...p} />;
  if (v.id === 'security') return <Security />;
  if (v.id === 'projects' || !p.project) return <ProjectsView {...p} />;
  if (v.id === 'home') return <Home {...p} />;
  if (v.id === 'who') return <Who {...p} page={v.page} />;
  if (v.id === 'person') return <PersonCharges {...p} personId={v.personId} page={v.page} />;
  if (v.id === 'charge') return <ChargeStep {...p} charge={findCharge(p.charges, v.chargeId)} />;
  if (v.id === 'charge-more') return <ChargeMore {...p} charge={findCharge(p.charges, v.chargeId)} />;
  if (v.id === 'charge-edit') return <ChargeEdit {...p} charge={findCharge(p.charges, v.chargeId)} />;
  if (v.id === 'cash') return <CashStep {...p} charge={findCharge(p.charges, v.chargeId)} />;
  if (v.id === 'wait') return <WaitStep {...p} charge={findCharge(p.charges, v.chargeId)} />;
  if (v.id === 'qr') return <QrStep {...p} charge={findCharge(p.charges, v.chargeId)} img={v.img} />;
  if (v.id === 'send-qr') return <SendQr {...p} charge={findCharge(p.charges, v.chargeId)} img={v.img} />;
  if (v.id === 'paid') return <PaidStep {...p} charge={findCharge(p.charges, v.chargeId)} />;
  if (v.id === 'receipt') return <ReceiptStep {...p} charge={findCharge(p.charges, v.chargeId)} />;
  if (v.id === 'more') return <More {...p} />;
  if (v.id === 'links') return <SentLinks {...p} />;
  if (v.id === 'end-project') return <EndProject {...p} />;
  if (v.id === 'places') return <PlacesHub {...p} />;
  if (v.id === 'seats') return <Seats {...p} page={v.page} only={v.only} />;
  if (v.id === 'seat') return <SeatDetail {...p} personId={v.personId} />;
  if (v.id === 'reg-qr') return <RegQr {...p} />;
  if (v.id === 'places-settings') return <PlacesSettings {...p} />;
  if (v.id === 'report') return <ReportView {...p} month={v.month} />;
  if (v.id === 'keyring-hub') return <KeyringHub {...p} />;
  if (v.id === 'keyrings') return <Keyrings {...p} page={v.page} />;
  if (v.id === 'keyring') return <KeyringDetail {...p} personId={v.personId} />;
  if (v.id === 'keyring-help') return <KeyringHelp />;
  if (v.id === 'keyring-write') return <KeyringWrite {...p} personId={v.personId} mode={v.mode} />;
  if (v.id === 'people') return <People {...p} page={v.page ?? 0} />;
  if (v.id === 'person-data') return <PersonData {...p} personId={v.personId} />;
  if (v.id === 'person-edit') return v.part === 'own' ? <PersonEditOwn {...p} personId={v.personId} /> : v.part === 'picture' ? <PersonEditPicture {...p} personId={v.personId} /> : <PersonEditHelpers {...p} personId={v.personId} />;
  if (v.id === 'charge-to') return <ChargeTo {...p} charge={findCharge(p.charges, v.chargeId)} />;
  if (v.id === 'add-person') return <AddPerson {...p} />;
  return <NewCharge {...p} personId={v.personId} />;
}

function Home({ accounts, people, charges, project, onView, signOut, vista, onAyuda }: StageProps) {
  // La presentación reducida se deriva de la vista; la lógica no cambia.
  const simple = vista === 'simplificada';
  const month = thisMonth();
  const collected = charges.filter((c) => c.month === month && c.status === 'PAID').reduce((n, c) => n + c.amount, 0);
  // A project that charges only in cash does not need a bank account.
  const hasAccount = accounts.length > 0 || !!project?.plans.some((x) => x.accountId === CASH_ONLY);
  const hasPeople = people.length > 0;
  const twice = charges.filter((c) => c.extraAmount != null && !c.extraSettledAt);
  const isGroup = !!groupPlan(project?.plans ?? []);
  const debtors = isGroup ? owing(people, charges, todayMx(Date.now())).length : 0;

  let primary: ReactNode;
  let extra: ReactNode = null;
  if (!hasAccount) {
    primary = <Choice primary mark="🏦" label="Agregar cuenta" hint="Ahí llega el dinero" onClick={() => onView({ id: 'add-account' })} />;
  } else if (!hasPeople) {
    primary = <Choice primary mark="👤" label="Agregar persona" hint="Nombre y WhatsApp" onClick={() => onView({ id: 'add-person' })} />;
    extra = isGroup ? null : <Choice mark="🐮" label="Crear otra vaquita" hint="Con otro monto u otro grupo" onClick={() => onView({ id: 'new-project' })} />;
  } else {
    primary = <Choice primary mark="💰" label="Cobrar" hint="Elegir a quién" onClick={() => onView({ id: 'who', page: 0 })} />;
  }

  // Sprint 5 L2: el recorrido simplificado solo aplica con cuenta y personas;
  // sin ellas se muestran los pasos de alta de hoy (en simplificada el guardián
  // de App redirige esas vistas al inicio: para dar de alta hay que volver a
  // la vista completa con el interruptor de arriba).
  const simpleHome = simple && hasAccount && hasPeople;

  return (
    <section className="stack" data-guion="inicio">
      {/* The name is already on the bar above; the heading stays for screen readers. */}
      <h1 className="sr-only">{project?.name || 'Mi proyecto'}</h1>
      <p className="overline">Este mes</p>
      <button type="button" className="stat" onClick={() => onView({ id: 'report', month })}>
        <p><strong>Cobrado en {monthName(month).toLowerCase()}:</strong></p>
        <p className="amount">{money(collected)}</p>
        <p className="hint">Ver el reporte del mes</p>
      </button>
      {simple && !simpleHome ? (
        <>
          <p className="lead" data-falta-alta>Todavía falta configurar tus cobros. Pide ayuda a alguien de confianza para hacerlo.</p>
          <Choice primary mark="🤝" label="Configurar con ayuda" hint="Ahí se arma tu lista de cobros" onClick={() => onAyuda(destinoAyuda(accounts, project, hasAccount))} />
        </>
      ) : simpleHome ? (
        <>
          <p className="lead">¿Qué quieres hacer?</p>
          <Choice primary mark="💰" label="Cobrar" hint="Elegir a quién" onClick={() => onView({ id: 'who', page: 0 })} />
          <Choice label="Ver quién falta" hint="Quién pagó y quién falta" onClick={() => onView(isGroup ? { id: 'owing', page: 0 } : { id: 'report', month })} />
        </>
      ) : (
        <>
          {primary}
          {extra}
          {!simple && isGroup && hasPeople ? <Choice mark="🔔" label="Quién falta" hint={debtors ? `${debtors === 1 ? '1 persona debe' : `${debtors} personas deben`}. Mándales recordatorio` : 'Todos están al corriente'} onClick={() => onView({ id: 'owing', page: 0 })} /> : null}
          {!simple && twice.length ? (
            <Choice attention icon={<span className="ico-emoji" aria-hidden="true">⚠️</span>} label={`Revisar pago doble (${twice.length})`} hint="Un cobro se pagó dos veces" onClick={() => onView({ id: 'paid', chargeId: twice[0].id })} />
          ) : null}
          {simple ? null : isGroup
            ? <Choice mark="🔗" label="Enlace para apuntarse" hint="El QR y el enlace del grupo" onClick={() => onView({ id: 'reg-qr' })} />
            : <Choice mark="🍕" label="La vaquita" hint="Quién pagó, el enlace y los recordatorios" onClick={() => onView({ id: 'vaquita' })} />}
          {!simple ? <Choice icon={<IcoBank />} label="Más opciones" hint="Personas, reporte, cuenta y enlaces" onClick={() => onView({ id: 'more' })} /> : null}
        </>
      )}
      {signOut ? <SignOut signOut={signOut} /> : null}
    </section>
  );
}

function ProjectsView(p: StageProps) {
  const { projects, totals, accounts, onPickProject, onView, signOut, vista, onAyuda } = p;
  const month = monthName(thisMonth()).toLowerCase();
  if (!projects.length) {
    return (
      <section className="stack" data-guion="bienvenida">
        <h1>Te damos la bienvenida</h1>
        {vista === 'simplificada' ? (
          <>
            <p className="lead" data-falta-alta>Todavía falta configurar tus cobros. Pide ayuda a alguien de confianza para hacerlo.</p>
            <Choice primary mark="🤝" label="Configurar con ayuda" hint="Ahí se arma tu lista de cobros" onClick={() => onAyuda(destinoAyuda(accounts, null, false))} />
          </>
        ) : (
          <>
            <p className="lead">Empieza creando tu primera vaquita o proyecto de cobro.</p>
            <Choice primary icon={<IcoPeople />} label="Crear nuevo proyecto" onClick={() => onView({ id: 'new-project' })} />
          </>
        )}
        {vista === 'simplificada' ? null : <Choice icon={<IcoBank />} label="Más opciones" hint="Cuenta que recibe, seguridad y ayuda" onClick={() => onView({ id: 'settings' })} />}
        <SampleButton {...p} />
        <Choice icon={<IcoKey />} label="Términos y condiciones" hint="Las reglas de uso: léelas antes de empezar" onClick={() => onView({ id: 'terms' })} />
        <Choice icon={<IcoKey />} label="Aviso de privacidad" hint="Qué datos tratamos: léelo antes de empezar" onClick={() => onView({ id: 'privacy' })} />
        {signOut ? <SignOut signOut={signOut} /> : null}
      </section>
    );
  }
  return (
    <section className="stack" data-guion="proyectos">
      <h1>Tus proyectos</h1>
      <p className="lead">Elige a cuál entrar.</p>
      {projects.filter((x) => !x.archived).map((x) => (
        <Choice key={x.id} primary={projects.filter((y) => !y.archived).length === 1} icon={<Glyph g={projectIcon(x, projects).glyph} img={projectIcon(x, projects).img} />} label={x.name || 'Sin nombre'} hint={`Cobrado en ${month}: ${money(totals?.[x.id] ?? 0)}`} onClick={() => onPickProject(x.id)} />
      ))}
      {vista === 'simplificada' ? null : <Choice icon={<IcoCash />} label="Crear nuevo proyecto" hint="Otra vaquita o cobro" onClick={() => onView({ id: 'new-project' })} />}
      {projects.some((x) => x.archived) ? <p className="overline">Archivados</p> : null}
      {projects.filter((x) => x.archived).map((x) => (
        <Choice key={x.id} icon={<Glyph g={projectIcon(x, projects).glyph} img={projectIcon(x, projects).img} />} label={x.name || 'Sin nombre'} hint="Archivado: entra para reactivarlo o borrarlo" onClick={() => onPickProject(x.id)} />
      ))}
      {vista === 'simplificada' ? null : <Choice icon={<IcoKey />} label="Más opciones" hint="Cuenta que recibe, seguridad y ayuda" onClick={() => onView({ id: 'settings' })} />}
      <SampleButton {...p} />
      <LegalLinks onOpen={(id) => onView({ id })} />
      {signOut ? <SignOut signOut={signOut} /> : null}
    </section>
  );
}

function NewProject(p: StageProps) {
  return <VaquitaForm {...p} />;
}

function Who({ people, charges, busy, onOpenPerson, onView, page, vista }: StageProps & { page: number }) {
  const simple = vista === 'simplificada';
  const month = thisMonth();
  const ranked = people
    .filter(canCharge)
    .map((person) => {
      const mine = charges.filter((c) => c.personId === person.id && c.month === month);
      const words = personWords(mine);
      const urgency = !mine.length ? 1 : words.kind === 'due' ? 0 : words.kind === 'wait' ? 2 : 3;
      return { person, words, urgency };
    })
    .sort((a, b) => a.urgency - b.urgency || a.person.name.localeCompare(b.person.name, 'es'));
  const slice = pageOf(ranked, page);
  return (
    <section className="stack" data-guion="quien">
      <Title kicker="Cobrar">{simple ? '¿A quién le cobras?' : '¿Quién paga?'}</Title>
      <p className="lead" role="status">{busy ? busyLabel : ranked.length ? 'Toca el nombre.' : 'Todavía nadie puede pagar.'}</p>
      {ranked.length ? null : (
        <p className="lead">{people.length ? 'Nadie en la lista puede pagar ahora. Revisa quién tiene lugar o agrega a alguien más.' : 'Agrega a la primera persona para empezar.'}</p>
      )}
      {slice.rows.map(({ person, words }) => (
        <button key={person.id} type="button" className="person" onClick={() => onOpenPerson(person.id)}>
          <Avatar person={person} />
          <span className="person-name">{person.name}</span>
          <Status kind={words.kind}>{words.text}</Status>
        </button>
      ))}
      {slice.more ? (
        <Choice label={slice.more.label} hint={slice.more.hint} onClick={() => onView({ id: 'who', page: slice.more!.page })} />
      ) : null}
      {simple ? null : <Choice icon={<IcoPeople />} label="Agregar persona" hint="Nombre y WhatsApp" onClick={() => onView({ id: 'add-person' })} />}
    </section>
  );
}

function PersonCharges({ people, charges, accounts, project, onCreateCharge, onStartNow, onView, personId, page, vista }: StageProps & { personId: string; page: number }) {
  const simple = vista === 'simplificada';
  const person = findPerson(people, personId);
  if (!person) return <Missing onHome={() => onView({ id: 'home' })} />;
  const month = thisMonth();
  const mine = charges.filter((c) => c.personId === personId && c.month === month);
  // In a group, what was not paid in earlier months is still owed, so it stays on top.
  const group = groupPlan(project?.plans ?? []);
  const owed = group ? charges.filter((c) => c.personId === personId && (c.month ?? '') < month && chargeKind(c) !== 'paid').sort((a, b) => (a.month ?? '').localeCompare(b.month ?? '')) : [];
  // Someone dado de baja from a group only settles what they owe: nothing new is charged to them.
  const out = !!group && person.status === 'RELEASED';
  const starts = group ? startOf(group, { startMonth: person.startMonth, joinedAt: person.regAt ?? person.createdAt }, todayMx(Date.now())) : '';
  type Row = { key: string; node: ReactNode };
  const chargeRow = (c: Chg): Row => ({
    key: c.id,
    node: (
      <button type="button" className="person" onClick={() => onView(chargeKind(c) === 'paid' ? { id: 'paid', chargeId: c.id } : { id: 'charge', chargeId: c.id })}>
        <span className="person-name">{c.concept}</span>
        <span className="person-amt">{money(c.amount)}</span>
        <Status kind={chargeKind(c)}>{chargeWords(c)}</Status>
      </button>
    ),
  });
  // Order: what is waiting for payment, what the project charges (set in its settings), an extraordinary one, then what is already paid.
  const due = duePlans(project?.plans ?? [], personId, charges, month).filter((d) => d.plan.accountId === CASH_ONLY || accounts.some((x) => x.id === d.plan.accountId));
  const rows: Row[] = [
    ...owed.map((c) => chargeRow({ ...c, concept: `${c.concept} · ${monthName(c.month)}` })),
    ...mine.filter((c) => chargeKind(c) !== 'paid').map(chargeRow),
    ...(starts > month && !simple && !person.self && !out ? [{
      key: 'starts',
      node: <Choice icon={<IcoCash />} label="Cobrar también este mes" hint={`Su primer mes es ${monthName(starts).toLowerCase()}`} onClick={() => onStartNow(personId)} />,
    }] : []),
    ...due.map((d): Row => ({
      key: 'plan-' + d.plan.id,
      node: (
        <Choice
          primary={!mine.some((c) => chargeKind(c) !== 'paid') && due[0] === d}
          mark={!mine.some((c) => chargeKind(c) !== 'paid') && due[0] === d ? '💰' : undefined}
          icon={<IcoCash />}
          label={`Cobrar ${money(d.plan.amount)}`}
          hint={d.plan.kind === 'ONCE' ? `${d.plan.concept} (una sola vez)` : `${d.plan.concept}, mes ${d.nth} de ${d.total}`}
          onClick={() => onCreateCharge(personId, d.plan.concept, d.plan.amount, d.plan.accountId, d.confirms)}
        />
      ),
    })),
    // También en la vista guiada: es un formulario de dos datos.
    ...(out ? [] : [{
      key: 'extra',
      node: <Choice icon={<IcoCash />} label="Cobro extraordinario" hint="Por ejemplo, una cooperación" onClick={() => onView({ id: 'new-charge', personId })} />,
    }]),
    ...mine.filter((c) => chargeKind(c) === 'paid').map(chargeRow),
    // What this person paid in earlier months: the receipt can still be sent.
    ...charges
      .filter((c) => c.personId === personId && c.month !== month && chargeKind(c) === 'paid')
      .sort((a, b) => (b.month ?? '').localeCompare(a.month ?? ''))
      .map((c): Row => ({
        key: 'old-' + c.id,
        node: (
          <button type="button" className="person" onClick={() => onView({ id: 'paid', chargeId: c.id })}>
            <span className="person-name">{c.concept} · {monthName(c.month)}</span>
            <span className="person-amt">{money(c.amount)}</span>
            <Status kind="paid">{chargeWords(c)}</Status>
          </button>
        ),
      })),
  ];
  const slice = pageOf(rows, page);
  return (
    <section className="stack" data-guion="cobros">
      <WhoLine name={person.name} person={person} />
      <Title kicker="Su cuenta">Sus cobros de {monthName(month).toLowerCase()}</Title>
      {slice.rows.map((row) => <div key={row.key}>{row.node}</div>)}
      {slice.more ? <Choice label={slice.more.label} hint={slice.more.hint} onClick={() => onView({ id: 'person', personId, page: slice.more!.page })} /> : null}
      {simple || out ? null : <Choice icon={<IcoPeople />} label="Sus datos" hint="Corregir su nombre, su WhatsApp o su otro número" onClick={() => onView({ id: 'person-data', personId })} />}
    </section>
  );
}

function ChargeStep({ charge, accounts, people, busy, onShowQr, onRequest, onView, vista }: StageProps & { charge: Chg | undefined }) {
  const simple = vista === 'simplificada';
  if (!charge) return <Missing onHome={() => onView({ id: 'home' })} />;
  const account = findAccount(accounts, charge.accountId);
  const canCell = ready(account);
  const who = findPerson(people, charge.personId);
  const name = who?.name || charge.personName;
  // With registered helpers the collector chooses who gets the request today; with none it goes to the person.
  const several = !!who && helpersOf(who).length > 0;
  return (
    <section className="stack" data-guion="cobrar">
      {simple ? <span hidden data-guiada /> : null}
      {canCell ? <span hidden data-pedir /> : null}
      <WhoLine name={name} person={findPerson(people, charge.personId)} />
      <Title kicker="Cobrar">¿Cómo paga?</Title>
      <p className="amount">{money(charge.amount)}</p>
      <p className="lead">{charge.concept}</p>
      {chargeKind(charge) === 'wait' ? <Status kind="wait">{chargeWords(charge)}</Status> : null}
      <CashHistory charge={charge} />
      {charge.accountId === CASH_ONLY ? <p className="lead">Solo efectivo.</p> : !canCell ? <Alert>Su cuenta aún no está lista.</Alert> : null}
      {canCell ? <Choice primary icon={<IcoQr />} label={busy ? busyLabel : simple ? 'Mostrar código QR' : 'Código QR'} onClick={() => onShowQr(charge.id)} /> : null}
      {canCell ? (
        <Choice
          icon={<IcoPhone />}
          label={busy ? busyLabel : several && !simple ? 'Pedir el pago por CoDi' : 'Pedir el pago a su celular'}
          hint="A su app del banco. No llega a todos los bancos"
          onClick={() => (several ? onView({ id: 'charge-to', chargeId: charge.id }) : onRequest(charge.id))}
        />
      ) : null}
      {CASH_ENABLED ? <Choice primary={!canCell} mark={!canCell ? '💵' : undefined} icon={<IcoCash />} label={simple ? 'Ya me pagó en efectivo' : 'Efectivo'} onClick={() => onView({ id: 'cash', chargeId: charge.id })} /> : null}
      {/* In the guided view there is no «Otras opciones», and one pending charge skips the person's page. */}
      {simple && who && who.status !== 'RELEASED' ? <Choice icon={<IcoCash />} label="Cobro extraordinario" hint="Por ejemplo, una cooperación" onClick={() => onView({ id: 'new-charge', personId: charge.personId })} /> : null}
      {simple ? null : <Choice icon={<span className="ico-emoji" aria-hidden="true">⋯</span>} label="Otras opciones" onClick={() => onView({ id: 'charge-more', chargeId: charge.id })} />}
    </section>
  );
}

/** What is used less often on a charge: correct it, another charge, the person's data. */
function ChargeMore({ charge, charges, accounts, people, onView }: StageProps & { charge: Chg | undefined }) {
  if (!charge) return <Missing onHome={() => onView({ id: 'home' })} />;
  const account = findAccount(accounts, charge.accountId);
  const who = findPerson(people, charge.personId);
  const lock = chargeLock(charge);
  // A name tap can skip the person's page: when something was already paid this month, offer the way back to it
  // (receipt, undo cash). That page also has the extraordinary charge and the person's data.
  const paidToo = charges.some((c) => c.personId === charge.personId && c.month === thisMonth() && c.status === 'PAID');
  return (
    <section className="stack">
      <WhoLine name={who?.name || charge.personName} person={who} />
      <h1>Otras opciones</h1>
      <p className="lead">{money(charge.amount)} · {charge.concept}. {account ? `Llega a ${account.alias}.` : charge.accountId === CASH_ONLY ? 'Solo efectivo.' : 'No encuentro la cuenta.'}</p>
      {lock.kind === 'sent' ? <p className="note" role="status"><IcoClock /><span>Ya se mandó. Se corrige después de {untilWords(lock.until)}.</span></p> : null}
      {lock.kind === 'expired' ? <p className="note" role="status"><IcoClock /><span>El código que se mandó ya caducó.</span></p> : null}
      {canEditCharge(lock) ? <Choice icon={<IcoCash />} label="Corregir este cobro" onClick={() => onView({ id: 'charge-edit', chargeId: charge.id })} /> : null}
      {paidToo ? (
        <Choice icon={<IcoPeople />} label="Sus otros cobros" onClick={() => onView({ id: 'person', personId: charge.personId, page: 0 })} />
      ) : (
        <>
          <Choice icon={<IcoCash />} label="Otro cobro" onClick={() => onView({ id: 'new-charge', personId: charge.personId })} />
          {who ? <Choice icon={<IcoPeople />} label="Sus datos" onClick={() => onView({ id: 'person-data', personId: who.id })} /> : null}
        </>
      )}
    </section>
  );
}

/** Correct the amount or the reason of a charge: only while it was not sent to pay, or after its code expired. */
function ChargeEdit({ charge, people, project, busy, formError, onEditCharge, onView }: StageProps & { charge: Chg | undefined }) {
  if (!charge) return <Missing onHome={() => onView({ id: 'home' })} />;
  const lock = chargeLock(charge);
  const back = () => onView({ id: 'charge', chargeId: charge.id });
  const person = findPerson(people, charge.personId);
  if (!canEditCharge(lock)) {
    return (
      <section className="stack">
        <WhoLine name={person?.name || charge.personName} person={person} />
        <h1>Este cobro ya no se corrige</h1>
        <Alert>{lock.kind === 'paid' ? 'Ya está pagado.' : `Ya se mandó a pagar y el código sirve hasta ${untilWords(lock.kind === 'sent' ? lock.until : new Date())}. Cuando caduque podrás corregirlo.`}</Alert>
      </section>
    );
  }
  const fixed = conceptLocked(charge, (project?.plans ?? []).map((p) => p.concept));
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    onEditCharge(charge.id, fixed ? charge.concept : String(data.get('concept') || ''), parseAmount(String(data.get('amount') || '')));
  };
  return (
    <section className="stack">
      <WhoLine name={person?.name || charge.personName} person={person} />
      <h1>Corregir el cobro</h1>
      {lock.kind === 'expired' ? <p className="note" role="status"><IcoClock /><span>El código anterior ya caducó. Al guardar, hay que mandar un código nuevo.</span></p> : null}
      <form className="stack" onSubmit={submit}>
        {formError ? <Alert>{formError}</Alert> : null}
        <Field label="¿Para qué es?"><input name="concept" defaultValue={charge.concept} autoComplete="off" required readOnly={fixed} /></Field>
        {fixed ? <p className="hint">Este cobro viene de lo que cobra el proyecto: aquí solo se cambia el monto.</p> : null}
        <Field label="¿Cuánto?"><input name="amount" defaultValue={String(charge.amount)} required inputMode="decimal" autoComplete="off" /></Field>
        <Choice primary type="submit" label={busy ? busyLabel : 'Guardar cambios'} />
        <Choice label="No cambiar nada" onClick={back} />
      </form>
    </section>
  );
}

/** The trace left by "Deshacer el efectivo": the latest time, and how many there were. */
function CashHistory({ charge }: { charge: Chg }) {
  const all = cashHistory(charge.cashLog);
  const last = all[all.length - 1];
  if (!last) return null;
  const day = new Date(last.undoneAt).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
  return <p className="note" role="status"><IcoClock /><span>Efectivo quitado el {day}: {last.reason === 'MISTAKE' ? 'fue un error' : 'no pagó'}.{all.length > 1 ? ` (${all.length} veces)` : ''}</span></p>;
}

function CashStep({ charge, people, busy, onCash, onView, vista }: StageProps & { charge: Chg | undefined }) {
  const simple = vista === 'simplificada';
  if (!charge) return <Missing onHome={() => onView({ id: 'home' })} />;
  return (
    <section className="stack" data-guion="cobrar-efectivo">
      <WhoLine name={charge.personName} person={findPerson(people, charge.personId)} />
      <h1>¿Recibiste {money(charge.amount)}?</h1>
      <p className="lead">Cuéntalos antes de confirmar. Es de {charge.concept}.</p>
      {chargeLock(charge).kind === 'sent' ? <Alert>Hay un código enviado. Pide que no lo paguen.</Alert> : null}
      <Choice primary mark="✅" label={busy ? busyLabel : 'Sí, ya lo recibí'} onClick={() => onCash(charge.id)} />
      {simple ? <Choice label="No, regresar" hint="Volver a ¿Cómo paga?" onClick={() => onView({ id: 'charge', chargeId: charge.id })} /> : null}
    </section>
  );
}

function WaitStep({ charge, people, busy, onCheck, onShowQr, onView, vista }: StageProps & { charge: Chg | undefined }) {
  const simple = vista === 'simplificada';
  if (!charge) return <Missing onHome={() => onView({ id: 'home' })} />;
  const who = findPerson(people, charge.personId);
  const dests = destinations(who?.tel ?? charge.tel, who ? helpersOf(who) : [], who?.sendTo, 4);
  const askedTo = charge.pushTel ? dests.find((d) => d.tel === charge.pushTel)?.label : undefined;
  return (
    <section className="stack" data-guion="esperando">
      <WhoLine name={charge.personName} person={findPerson(people, charge.personId)} />
      <h1>Esperando el pago</h1>
      <p className="amount">{money(charge.amount)}</p>
      <Status kind="wait">Esperando el pago</Status>
      <p className="lead">{askedTo ? `Se pidió a ${askedTo}. ` : ''}Cuando pague, aquí se marca solo. Si ya pagó y no cambia, revisa.</p>
      <Choice primary icon={<IcoClock />} label={busy ? busyLabel : 'Revisar si ya pagó'} hint="Le preguntamos a Pey" onClick={() => onCheck(charge.id)} />
      {dests.length > 1 && !simple ? <Choice icon={<IcoPhone />} label="Pedirlo a otra persona" hint="Si no le llegó el aviso" onClick={() => onView({ id: 'charge-to', chargeId: charge.id })} /> : null}
      <Choice icon={<IcoQr />} label="Mostrar el código otra vez" hint="Hace uno nuevo" onClick={() => onShowQr(charge.id)} />
      {CASH_ENABLED ? <Choice icon={<IcoCash />} label="Ya lo recibí en efectivo" hint="Si no fue por celular" onClick={() => onView({ id: 'cash', chargeId: charge.id })} /> : null}
    </section>
  );
}

function PaidStep({ charge, people, busy, onUndoCash, onSettleExtra, onReset, onView, vista }: StageProps & { charge: Chg | undefined }) {
  const simple = vista === 'simplificada';
  const [asking, setAsking] = useState(false);
  if (!charge) return <Missing onHome={() => onReset({ id: 'home' })} />;
  const twice = charge.extraAmount != null && !charge.extraSettledAt ? charge.extraAmount : null;
  const name = findPerson(people, charge.personId)?.name || charge.personName;
  const old = paidWithOldCode(charge);
  if (asking) {
    return (
      <section className="stack">
        <WhoLine name={name} person={findPerson(people, charge.personId)} />
        <h1>¿Quitar el pago en efectivo?</h1>
        <p className="amount">{money(charge.amount)}</p>
        <Alert>{charge.extraAmount != null ? 'Quedará pagado por celular.' : 'Quedará sin pagar. Avísale.'}</Alert>
        <Choice primary mark="✅" label="Sí me pagó, dejarlo así" onClick={() => setAsking(false)} />
        {(Object.keys(UNDO_WORDS) as UndoReason[]).map((reason) => (
          <Choice key={reason} danger label={busy ? busyLabel : UNDO_WORDS[reason]} hint="Quitar el efectivo" onClick={() => onUndoCash(charge.id, reason)} />
        ))}
      </section>
    );
  }
  return (
    <section className="stack" data-guion="pagado">
      <Result kind="paid" title="Ya pagó" text={`${name} pagó ${money(charge.amount)}. ${charge.concept}.`} />
      {old ? <Alert>Pagó con un código anterior. El cobro se había corregido a {money(old.shouldBe)}, pero se pagaron {money(old.paid)}. Revisa si hay que devolver o abonar la diferencia.</Alert> : null}
      {twice != null ? (
        <>
          <Alert>También pagó {money(twice)} por celular.</Alert>
          {simple ? null : <Choice label={busy ? busyLabel : 'Ya lo resolví'} hint="Devolví o aboné uno" onClick={() => onSettleExtra(charge.id)} />}
        </>
      ) : null}
      <Status kind="paid">{chargeWords(charge)}</Status>
      <CashHistory charge={charge} />
      <Choice primary mark="💬" label="Enviar comprobante" hint="Por WhatsApp" onClick={() => onView({ id: 'receipt', chargeId: charge.id })} />
      <Choice icon={<IcoPeople />} label="Siguiente persona" onClick={() => onReset({ id: 'who', page: 0 })} />
      {charge.via === 'CASH' && !simple ? <Choice icon={<IcoCash />} label="Deshacer el efectivo" hint="Si no te pagó" onClick={() => setAsking(true)} /> : null}
    </section>
  );
}

function QrStep({ charge, people, img, busy, onCheck, onView, vista }: StageProps & { charge: Chg | undefined; img: string }) {
  const simple = vista === 'simplificada';
  if (!charge) return <Missing onHome={() => onView({ id: 'home' })} />;
  return (
    <section className="stack" data-guion="codigo">
      <WhoLine name={charge.personName} person={findPerson(people, charge.personId)} />
      <p className="overline">Código para pagar</p>
      <h1 className="amount">{money(charge.amount)}</h1>
      <img className="shot qr" alt={`Código para que ${charge.personName} pague ${money(charge.amount)}`} src={`data:image/png;base64,${img}`} />
      {simple ? <p className="lead">Que lo escanee con la app de su banco.</p> : null}
      <Choice primary mark="💬" label="Mandar por WhatsApp" onClick={() => onView({ id: 'send-qr', chargeId: charge.id, img })} />
      {CASH_ENABLED && !simple ? <Choice icon={<IcoCash />} label="Efectivo" onClick={() => onView({ id: 'cash', chargeId: charge.id })} /> : null}
      {simple ? <p className="lead">Esperando el pago. Cuando pague, aquí se marca solo.</p> : null}
      <button type="button" className="link-btn" onClick={() => onCheck(charge.id)}>{busy ? busyLabel : 'Revisar si ya pagó'}</button>
    </section>
  );
}

function destsFor(people: Per[], tel: string, personId: string): Dest[] {
  const person = people.find((x) => x.id === personId) ?? people.find((x) => x.tel === tel);
  return destinations(tel, person ? helpersOf(person) : [], person?.sendTo);
}

function SendQr({ charge, img, charges, accounts, people, project, onShareLink, onGroupLink, onView }: StageProps & { charge: Chg | undefined; img: string }) {
  if (!charge) return <Missing onHome={() => onView({ id: 'home' })} />;
  // The payer's own page can ask their bank for the payment, which the picture of the code cannot. It shows the
  // oldest unpaid charge of the project, so it is only sent when that is this one.
  const who = findPerson(people, charge.personId);
  const pending = charges.filter((c) => c.personId === charge.personId && c.status !== 'PAID');
  const personal = !!project && !!who && who.status !== 'RELEASED' && who.status !== 'WAITLIST' && currentPeriodCharge(pending)?.id === charge.id;
  const card = {
    projectName: project?.name || findAccount(accounts, charge.accountId)?.alias || 'Cóbrate bonito',
    payerName: charge.personName,
    concept: charge.concept,
    amount: charge.amount,
    qrPng: img,
  };
  return (
    <PictureSend
      title="Mandar el código"
      alt={`Código para que ${charge.personName} pague ${money(charge.amount)}`}
      svg={payCardSvg(card)}
      filename={`codigo-${folioOf(charge.id)}.png`}
      msg={(personal ? payPageText : payText)(card, destsFor(people, charge.tel, charge.personId)[0]?.name ?? '')}
      link={{ kind: 'PAY', title: `Código para pagar · ${card.projectName}`, description: `Para pagar ${money(card.amount)} de ${card.concept} por ${card.payerName}. Abre la app de tu banco, elige CoDi y escanea el código.`, onShareLink: personal ? async () => personalLink(await onGroupLink(), charge.personId) : onShareLink }}
      dests={destsFor(people, charge.tel, charge.personId)}
    />
  );
}

function ReceiptStep({ charge, accounts, people, project, onShareLink, onView }: StageProps & { charge: Chg | undefined }) {
  if (!charge) return <Missing onHome={() => onView({ id: 'home' })} />;
  const account = findAccount(accounts, charge.accountId);
  return (
    <ReceiptView
      onShareLink={onShareLink}
      dests={destsFor(people, charge.tel, charge.personId)}
      data={{
        folio: folioOf(charge.id),
        projectName: project?.name || account?.alias || 'Cóbrate bonito',
        payerName: charge.personName,
        concept: charge.concept,
        amount: charge.amount,
        via: charge.via === 'CASH' ? 'CASH' : 'CODI',
        // Cash goes to the collector's hand: the vaquita's name. A CoDi payment shows the account as asterisks plus its last 4 digits.
        recipient: charge.via === 'CASH' || !account ? project?.name || 'Cóbrate bonito' : maskClabe(account.clabe),
        paidAt: charge.paidAt ?? new Date().toISOString(),
      }}
    />
  );
}

function Accounts({ accounts, page, onView }: StageProps & { page: number }) {
  type Row = { key: string; node: ReactNode };
  const rows: Row[] = accounts.map((a) => {
    const words = accountWords(a);
    return {
      key: a.id,
      node: (
        <button type="button" className="person" onClick={() => onView({ id: 'account', accountId: a.id })}>
          <span className="person-name">{a.alias} ••••{a.clabe.slice(-4)}</span>
          <Status kind={words.kind}>{words.text}</Status>
        </button>
      ),
    };
  });
  rows.push({
    key: 'new',
    node: <Choice primary={accounts.length === 0} icon={<IcoBank />} label="Agregar cuenta" hint="CLABE de 18 números" onClick={() => onView({ id: 'add-account' })} />,
  });
  const slice = pageOf(rows, page);
  return (
    <section className="stack">
      <h1>Cuenta que recibe</h1>
      <p className="lead">Es la cuenta a la que llega el dinero.</p>
      {slice.rows.map((row) => <div key={row.key}>{row.node}</div>)}
      {slice.more ? <Choice label={slice.more.label} hint={slice.more.hint} onClick={() => onView({ id: 'accounts', page: slice.more!.page })} /> : null}
    </section>
  );
}

function AccountStep({ account, busy, project, projects, people: crew, charges, onRegister, onRefresh, onDeleteAccount, onView }: StageProps & { account: Acc | undefined }) {
  const [asking, setAsking] = useState(false);
  const [again, setAgain] = useState(false);
  if (!account) return <Missing onHome={() => onView({ id: 'home' })} />;
  const words = accountWords(account);
  const active = account.codiStatus === 'ACTIVE';
  const hasPeople = crew.length > 0;
  // Vaquitas that collect into this account (§7.5): deleting it leaves them with no receiving account,
  // and an open signup cannot close and split until the vaquita has an account again (see closeSignup.ts).
  const using = projects.filter((x) => x.accountId === account.id);
  const usingWords = using.length === 0
    ? 'Ninguna vaquita cobra a esta cuenta.'
    : `${using.length === 1 ? 'Una vaquita cobra' : `${using.length} vaquitas cobran`} a esta cuenta: al quitarla se quedan sin cuenta para recibir el dinero. Si tienes otra cuenta activa, las personas nuevas que se sumen cobrarán a esa, pero una inscripción abierta no se podrá cerrar y repartir hasta que la vaquita tenga cuenta otra vez.`;
  // A charge already sent to Pey and still unpaid is paid into this account: deleting it now would lose track of it.
  const waiting = charges.some((c) => c.accountId === account.id && c.status !== 'PAID' && c.transactionId);

  // The Pey key was changed: Pey does not know the account registered with the old key, so it is sent again.
  if (again) {
    return (
      <section className="stack">
        <h1>¿Registrarla otra vez en Pey?</h1>
        <p className="lead">{account.alias}</p>
        <Alert>Hazlo solo si cambiaste la llave de Pey. Mientras se revisa la cuenta nueva, solo se puede cobrar en efectivo.</Alert>
        <Choice primary icon={<IcoBank />} label={busy ? busyLabel : 'Sí, registrarla otra vez'} onClick={() => { setAgain(false); onRegister(account.id); }} />
        <Choice label="No" onClick={() => setAgain(false)} />
      </section>
    );
  }
  return (
    <section className="stack">
      <h1>{account.alias}</h1>
      <p className="lead">{account.legalName}</p>
      <p className="lead">CLABE que termina en {account.clabe.slice(-4)}</p>
      <Status kind={words.kind}>{words.text}</Status>
      {account.errorMessage ? <Alert>{accountErrorWords(account.errorMessage)}</Alert> : null}
      {/* Account in error (§7.2/§7.4): what it means, what to check, when to re-register, whom to tell. */}
      {account.codiStatus === 'ERROR' ? (
        <>
          <p className="lead">Pey no pudo validar esta cuenta, así que no se puede cobrar a ella. La cuenta sigue guardada en la app.</p>
          <h2 className="ask">Qué revisar</h2>
          <ol className="steps-list">
            <li>Que el nombre del titular sea exactamente el que aparece en tu banco.</li>
            <li>Que la CLABE tenga 18 números y sea de la cuenta correcta.</li>
            <li>Que la cuenta tenga CoDi habilitado en la app o en una sucursal de tu banco.</li>
          </ol>
          <p className="lead">Si algo estaba mal, corrígelo eliminando la cuenta y agregándola de nuevo con los datos correctos. Si todo está bien, vuelve a registrarla solo si cambiaste la llave de Pey o si te lo indicaron.</p>
          <p className="lead">Si sigue con error después de revisarlo, avísanos: <a className="link-btn" href="mailto:maripily.pc@comunidad.unam.mx">escríbenos</a>.</p>
        </>
      ) : null}
      {account.peyId && !active && (account.lastCheckedAt ?? account.registeredAt) ? <p className="lead">Última revisión: {dateTimeLabel((account.lastCheckedAt ?? account.registeredAt)!)}.</p> : null}
      {/* The 5-business-day expectation, from the start (§7.4): it used to appear only after 3 manual taps. */}
      {account.peyId && !active && account.codiStatus !== 'ERROR' ? (
        <>
          <Alert>{waitWords(account.registeredAt, Date.now())}</Alert>
          {waitStage(account.registeredAt, Date.now()) !== 'normal' ? <p className="lead">Si tu banco dice que sí, avísanos: <a className="link-btn" href="mailto:maripily.pc@comunidad.unam.mx">escríbenos</a>.</p> : null}
        </>
      ) : null}
      {!account.peyId ? <p className="lead">Antes de registrarla, revisa en la app de tu banco que la cuenta tenga CoDi habilitado.</p> : null}
      {!account.peyId ? (
        <Choice primary icon={<IcoBank />} label={busy ? busyLabel : 'Registrar para cobrar'} hint="La revisa el banco" onClick={() => onRegister(account.id)} />
      ) : null}
      {account.peyId && !active ? (
        <Choice primary icon={<IcoClock />} label={busy ? busyLabel : 'Revisar si ya está lista'} onClick={() => onRefresh(account.id)} />
      ) : null}
      {/* A ready account opens both ways: start a vaquita, or work on the one that exists (add people, charge). */}
      {active ? <Choice primary mark="🐮" label={project ? 'Crear una vaquita nueva' : 'Crear mi primera vaquita'} hint="Tu cuenta ya está lista" onClick={() => onView({ id: 'new-project' })} /> : null}
      {active && project && !hasPeople ? <Choice mark="👤" label="Agregar persona" hint={`A ${project.name || 'tu vaquita'}`} onClick={() => onView({ id: 'add-person' })} /> : null}
      {active && project && hasPeople ? <Choice mark="💰" label="Cobrar" onClick={() => onView({ id: 'who', page: 0 })} /> : null}
      {account.peyId && !asking ? <Choice icon={<IcoBank />} label="Registrarla otra vez en Pey" hint="Solo si cambiaste la llave de Pey" onClick={() => setAgain(true)} /> : null}
      {!asking ? (
        <Choice danger label="Eliminar cuenta" hint={account.codiStatus === 'ERROR' ? 'Tiene un error' : 'Ya no la necesito'} onClick={() => setAsking(true)} />
      ) : (
        <div className="stack">
          <Alert>Se quita de esta app. {usingWords} Los cobros que ya hiciste se conservan, pero sin el nombre de la cuenta. En Pey la cuenta sigue registrada.{waiting ? ' Hay cobros esperando pago a esta cuenta: espera a que paguen antes de eliminarla.' : ''}</Alert>
          <Choice danger label={busy ? busyLabel : 'Sí, eliminar'} onClick={() => onDeleteAccount(account.id)} />
          <Choice label="No" onClick={() => setAsking(false)} />
        </div>
      )}
    </section>
  );
}

function AddAccount({ accounts, busy, formError, onAddAccount, onView, project }: StageProps) {
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    onAddAccount({
      alias: String(data.get('alias') || ''),
      legalName: String(data.get('legal') || ''),
      clabe: String(data.get('clabe') || ''),
      entity: data.get('entity') === 'BUSINESS' ? 'BUSINESS' : 'PERSON',
    });
  };
  return (
    <section className="stack">
      <h1>Configura dónde recibirás el dinero</h1>
      <p className="lead">Para cobrar por CoDi, la cuenta donde recibirás el dinero debe tener CoDi habilitado en tu banco. Primero guardaremos los datos y después los enviaremos a Pey para validación.</p>
      <button type="button" className="link-btn" onClick={() => onView({ id: 'help' })}>¿Qué es CoDi y qué revisa Pey?</button>
      <form className="stack" onSubmit={submit}>
        {formError ? <Alert>{formError}</Alert> : null}
        <Field label="Nombre corto"><input name="alias" required autoComplete="off" placeholder="Ej. Cuenta personal" /></Field>
        <p className="hint">Así la vas a reconocer.</p>
        <Field label="Nombre de quien es la cuenta"><input name="legal" required autoComplete="name" /></Field>
        <p className="hint">Escríbelo tal como aparece en tu banco.</p>
        <Field label="CLABE, 18 números"><input name="clabe" required inputMode="numeric" autoComplete="off" /></Field>
        <p className="hint">Son 18 números, sin espacios. La cuenta debe tener CoDi habilitado en tu banco.</p>
        <p className="note">Tu CLABE se usa para registrar la cuenta receptora. En la app mostraremos solo los últimos cuatro dígitos.</p>
        <Field label="¿De quién es la cuenta?">
          <select name="entity" defaultValue="PERSON">
            <option value="PERSON">Persona</option>
            <option value="BUSINESS">Negocio o institución</option>
          </select>
        </Field>
        <Choice primary type="submit" label={busy ? busyLabel : 'Guardar'} />
        <Volver onClick={() => onView(project || accounts.length ? { id: 'accounts', page: 0 } : { id: 'new-project' })} />
      </form>
    </section>
  );
}

function NewCharge({ people, accounts, personId, busy, formError, onCreateCharge, onView }: StageProps & { personId: string }) {
  const person = findPerson(people, personId);
  if (!person) return <Missing onHome={() => onView({ id: 'home' })} />;
  const only = accounts.length === 1 ? accounts[0] : null;
  if (!CASH_ENABLED && !accounts.length) {
    return (
      <section className="stack">
        <WhoLine name={person.name} person={person} />
        <h1>Cobro extraordinario</h1>
        <Alert>Primero agrega la cuenta donde recibes el dinero.</Alert>
        <Choice primary icon={<IcoBank />} label="Agregar cuenta" onClick={() => onView({ id: 'add-account' })} />
      </section>
    );
  }
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const accountId = only ? only.id : accounts.length ? String(data.get('account') || '') : CASH_ONLY;
    onCreateCharge(person.id, String(data.get('concept') || ''), parseAmount(String(data.get('amount') || '')), accountId, false); // an extraordinary charge never confirms a place
  };
  return (
    <section className="stack" data-guion="extraordinario">
      <WhoLine name={person.name} person={person} />
      <h1>Cobro extraordinario</h1>
      <p className="lead">Para algo que no es el cobro de siempre, por ejemplo una cooperación para un evento.</p>
      <form className="stack" onSubmit={submit}>
        {formError ? <Alert>{formError}</Alert> : null}
        <Field label="¿Para qué es?"><input name="concept" placeholder="Ej. Cooperación" autoComplete="off" required /></Field>
        <Field label="¿Cuánto?">
          <input name="amount" required inputMode="decimal" autoComplete="off" placeholder="Ej. 50" /> {/* only a hint: an empty amount is refused when creating the charge */}
        </Field>
        {!accounts.length ? <p className="lead">Solo efectivo.</p> : only ? <p className="lead">El dinero llega a {only.alias}.</p> : (
          <Field label="¿A qué cuenta llega?">
            <select name="account" required defaultValue="">
              <option value="" disabled>Elige la cuenta</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.alias}</option>)}
              {CASH_ENABLED ? <option value={CASH_ONLY}>Solo efectivo</option> : null}
            </select>
          </Field>
        )}
        <Choice primary type="submit" label={busy ? busyLabel : 'Crear cobro'} />
      </form>
    </section>
  );
}

function Missing({ onHome }: { onHome: () => void }) {
  return (
    <section className="stack">
      <Result kind="bad" title="Ya no está" text="Ese dato ya no está en la lista." />
      <Choice primary label="Volver al inicio" onClick={onHome} />
    </section>
  );
}
