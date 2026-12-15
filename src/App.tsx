import { listAll } from './listAll';
import { undoCash, type UndoReason } from './payments';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { generateClient } from 'aws-amplify/data';
import { confirmUserAttribute, fetchUserAttributes, sendUserAttributeVerificationCode } from 'aws-amplify/auth';
import { SAMPLE_USER } from './features';
import { sampleData } from './sampleData';
import type { Schema } from '../amplify/data/resource';
import type { Acc, Chg, NewPerson, Per, Proj, View } from './model';
import { AccountNotice } from './AccountNotice';
import { accountForNewProject, moveToAccount } from './projectAccount';
import { freeSpots, isFull, placesOn, takesPlaceByStatus } from './places';
import { canEditCharge, chargeLock, untilWords } from './chargeEdit';
import { planAddPerson, sentWarning, whyNotAdd, type AddPlan } from './addToVaquita';
import { pickEmblems } from './emblems';
import { KEY_PARAM, codeFromAddress, newKeyCode, resolveTap } from './keyring';
import { legacyPlan, parsePlans, serializePlans, onlyPending, type Plan } from './plans';
import { firstMonth, groupPlan, keepsPhone, missingCharges, tapCharge } from './group';
import { isValidClabe } from './clabe';
import { buildOpenVaquita, buildVaquita, MAX_HEADS, parseVaquita, PAY_SHARE_TTL_MS, pesos, todayMx } from './vaquita';
import { closeSignup, type CloseStore } from './closeSignup';
import { useStepUp } from './StepUpDialog';
import { checkProjectCreated, createProjectOnce, newCreateKey, type CreateCheck, type CreateOutcome, type CreateStore, type ProjectCreateInput } from './createProject';
import { chargeKind, thisMonth, CASH_ONLY } from './model';
import { feedback } from './feedback';
import { getA11y, reloadA11y, speak, stopSpeak, updateA11y } from './a11y';
import { guionActual } from './guion';
import { Stage } from './screens';
import { applyVista, loadVista, saveVista, sirveEnGuiada, type Vista } from './vista';
import { explainProblem, type Problem, type Topic } from './problems';
import { shareLink, shortLinksWork } from './links';
import { existingGroupLink, groupLinkExpiry } from './groupLink';
import QRCode from 'qrcode';
import { Alert, AyudaBanner, Choice, LeaveGuard, Shell, useLeaveGuard } from './ui';
import { ProjectBar, ProjectMenu } from './ProjectBar';
import type { LinkRow } from './linkList.ts';
import outputs from '../amplify_outputs.json';

const shareUrl = (outputs as { custom?: { shareUrl?: string } }).custom?.shareUrl ?? '';

/** Sprint 5 L2, Punto 3: vistas que no existen en la vista simplificada.
    Navegar a una redirige al inicio (ver `go`). `key-tap` (entrada por llavero
    NFC), `guia` y `access` no se bloquean. */
const HIDDEN_IN_SIMPLE: ReadonlySet<string> = new Set([
  'more', 'settings', 'danger', 'end-project', 'links', 'security', 'accounts', 'account',
  'add-account', 'people', 'person-data', 'person-edit',
  'charge-more', 'charge-edit', 'add-person', 'places', 'seats',
  'seat', 'reg-qr', 'places-settings', 'keyring-hub', 'keyrings', 'keyring',
  'keyring-help', 'keyring-write', 'vaquita', 'group', 'new-project',
  'join-self',
]);

const client = generateClient<Schema>();

/** The backend calls behind a vaquita creation, behind the idempotency key (see createProject.ts). */
const projectStore: CreateStore = {
  create: async (input) => {
    const r = await client.models.Project.create(input);
    return { ok: !r.errors?.length && !!r.data?.id };
  },
  get: async (id) => {
    const r = await client.models.Project.get({ id });
    if (r.data) return 'found';
    if (r.errors?.length) return 'unknown';
    return 'not-found';
  },
};
type Account = Schema['Account']['type'];
type Person = Schema['Person']['type'];
type Charge = Schema['Charge']['type'];
type Project = Schema['Project']['type'];

function mapProject(p: Project): Proj | null {
  if (!p.id || !p.token || p.open == null || p.capacity == null || p.holdDays == null) return null;
  const saved = parsePlans(p.plansJson);
  const plans = saved.length ? saved : legacyPlan(p.monthlyAmount, p.monthlyConcept, p.accountId, new Date());
  return { id: p.id, name: p.name, icon: p.icon, open: p.open, showNames: p.showNames, archived: p.archived, token: p.token, capacity: p.capacity, holdDays: p.holdDays, monthlyConcept: p.monthlyConcept, monthlyAmount: p.monthlyAmount, accountId: p.accountId, plans, vaquita: parseVaquita(p.vaquitaJson), createdAt: p.createdAt };
}

/** Random token, base64url. 24 bytes for a project; 16 bytes (22 characters, still 128 bits) for the short link of a picture. */
function newToken(bytes = 24): string {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...b)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function mapAccount(a: Account): Acc | null {
  if (!a.id || !a.alias || !a.legalName || !a.clabe) return null;
  return {
    id: a.id,
    alias: a.alias,
    legalName: a.legalName,
    clabe: a.clabe,
    entity: a.entity === 'BUSINESS' ? 'BUSINESS' : 'PERSON',
    peyId: a.peyId,
    codiStatus: a.codiStatus,
    errorMessage: a.errorMessage,
    registeredAt: a.registeredAt,
    lastCheckedAt: a.lastCheckedAt,
  };
}

function mapPerson(p: Person): Per | null {
  if (!p.id || !p.name || !p.tel) return null;
  return {
    id: p.id,
    name: p.name,
    tel: p.tel,
    status: p.status,
    heldOn: p.heldOn,
    via: p.via,
    helpers: (p.helpers ?? []).filter((h): h is string => !!h),
    regAt: p.regAt,
    projectId: p.projectId,
    sendTo: p.sendTo,
    consentShared: p.consentShared,
    helperInfo: (p.helpers ?? []).map((tel, i) => ({ tel: tel ?? '', name: p.helperNames?.[i] ?? '', rel: p.helperRels?.[i] ?? '' })).filter((h) => !!h.tel),
    emblem: p.emblem,
    photo: p.photo,
    keyCode: p.keyCode,
    keyOn: p.keyOn,
    keyAt: p.keyAt,
    self: p.self,
    startMonth: p.startMonth,
    createdAt: p.createdAt,
  };
}

function mapCharge(c: Charge): Chg | null {
  if (!c.id || !c.personId || !c.personName || !c.tel || !c.accountId || !c.concept || c.amount == null || !c.month) return null;
  return {
    id: c.id,
    personId: c.personId,
    personName: c.personName,
    tel: c.tel,
    accountId: c.accountId,
    concept: c.concept,
    amount: c.amount,
    month: c.month,
    via: c.via,
    status: c.status,
    transactionId: c.transactionId,
    pushTel: c.pushTel,
    paidAt: c.paidAt,
    correctedAmount: c.correctedAmount,
    extraAmount: c.extraAmount,
    extraSettledAt: c.extraSettledAt,
    extraPaidAt: c.extraPaidAt,
    extraTx: c.extraTx,
    cashLog: c.cashLog,
    sentAmount: c.sentAmount,
    sentAt: c.sentAt,
    updatedAt: c.updatedAt,
    confirmsPlace: c.confirmsPlace,
    projectId: c.projectId,
  };
}

const lockWasExpired = (c: Chg) => chargeLock(c).kind === 'expired';

export default function App({ signOut }: { signOut?: () => void }) {
  const [accounts, setAccounts] = useState<Acc[]>([]);
  const [allPeople, setPeople] = useState<Per[]>([]);
  const [allCharges, setCharges] = useState<Chg[]>([]);
  const [projects, setProjects] = useState<Proj[]>([]);
  const [projectId, setProjectId] = useState<string | null>(null);
  const projectsRef = useRef<Proj[]>([]);
  // One request per vaquita, so opening two screens never makes two group links.
  const groupLinks = useRef(new Map<string, Promise<string>>());

  // Everything below works on ONE project (taller). Rows saved before projects existed belong to the oldest one.
  const project = useMemo(() => projects.find((x) => x.id === projectId) ?? null, [projects, projectId]);
  const legacyId = useMemo(
    () => [...projects].sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''))[0]?.id ?? null,
    [projects],
  );
  const mine = (pid?: string | null) => (pid ? pid === projectId : projectId === legacyId);
  const totals = useMemo(() => {
    const t: Record<string, number> = {};
    for (const c of allCharges) {
      const pid = c.projectId ?? legacyId;
      if (pid && c.status === 'PAID' && c.month === thisMonth()) t[pid] = (t[pid] ?? 0) + c.amount;
    }
    return t;
  }, [allCharges, legacyId]);
  const people = useMemo(() => allPeople.filter((x) => mine(x.projectId)), [allPeople, projectId, legacyId]); // eslint-disable-line react-hooks/exhaustive-deps
  const charges = useMemo(() => allCharges.filter((x) => mine(x.projectId)), [allCharges, projectId, legacyId]); // eslint-disable-line react-hooks/exhaustive-deps
  const [view, setView] = useState<View>({ id: 'loading' });
  const [hist, setHist] = useState<View[]>([]);
  const [busy, setBusy] = useState(false);
  // A ref, not just the state above: two taps in the same tick both still see `busy` as false,
  // so the ref is what stops the second dispatch from running (see run()).
  const busyRef = useRef(false);
  const [formError, setFormErrorState] = useState('');
  const [formErrorSeq, setFormErrorSeq] = useState(0);
  /** Setting an error also bumps the sequence, so the focus effect below runs again even when
   * the same message is set twice in a row. */
  const setFormError = useCallback((message: string) => {
    setFormErrorState(message);
    if (message) setFormErrorSeq((n) => n + 1);
  }, []);

  // After an invalid submit the focus goes to the first error, so a keyboard or screen reader user lands
  // on it instead of staying on the button. The error is found by its text among the alerts in the panel.
  useEffect(() => {
    if (!formError) return;
    const t = setTimeout(() => {
      const alerts = [...document.querySelectorAll('main [role="alert"]')];
      const target = alerts.find((a) => a.textContent?.includes(formError)) as HTMLElement | undefined;
      target?.focus();
    }, 0);
    return () => clearTimeout(t);
  }, [formError, formErrorSeq]);
  // A vaquita creation whose result could not be confirmed (timeout or unclear failure): the key
  // is kept so "Revisar si se creó" — and any later tap on "Crear vaquita" — finds the same vaquita.
  const createKeyRef = useRef<string | null>(null);
  const [createPending, setCreatePending] = useState(false);
  const [note, setNote] = useState('');
  // La vista (completa o simplificada): se lee de este navegador y se guarda al cambiar.
  const [vista, setVista] = useState<Vista>(() => loadVista());
  // El atributo en la raíz sigue al estado, para que el CSS lea la vista actual.
  useEffect(() => { applyVista(vista); }, [vista]);
  // Configurar con ayuda: la vista completa se usa solo mientras alguien arma los cobros; no se guarda,
  // así que al recargar se vuelve a la vista guiada elegida.
  const [ayuda, setAyuda] = useState(false);
  function changeVista(next: Vista) {
    const apply = () => {
      setAyuda(false);
      setVista(next);
      saveVista(next);
      // The voice buttons only exist in the guided view: leaving it must not leave the app talking.
      if (next === 'completa') { updateA11y({ voice: false }); stopSpeak(); }
      setNote(next === 'simplificada' ? 'Vista guiada activada.' : 'Vista completa activada.');
    };
    // The guided view has no setup screens: from one of them, go home (asking first if something was typed).
    if (next === 'simplificada' && !sirveEnGuiada(view.id)) {
      guard.guard(() => { apply(); setHist([]); setView(project ? { id: 'home' } : { id: 'projects' }); });
    } else apply();
  }
  const [problem, setProblem] = useState<Problem | null>(null);
  // Step-up for sensitive actions (see stepUp.ts): a pending action is stored here and only runs
  // after Cognito accepted a fresh code. Navigating away cancels it.
  const { stepUpDialog, requestStepUp, cancelStepUp, stepUpPending } = useStepUp();
  // Adding a person would change the amounts while payment codes are still valid: waiting for the organizer's decision.
  const [warnAdd, setWarnAdd] = useState<{ input?: NewPerson; many?: NewPerson[]; count: number; until?: Date } | null>(null);
  const retryRef = useRef<(() => void) | null>(null);
  // A screen with steps of its own (add person) takes the bar's "Atrás" first; it returns true when it went back inside itself.
  const interceptRef = useRef<(() => boolean) | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;

  // Asks before a tap on the bottom bar throws away what was typed in a form.
  // The menu under the project bar. It closes by itself when the screen changes.
  const [menu, setMenu] = useState(false);
  useEffect(() => { setMenu(false); }, [view]);
  const guard = useLeaveGuard(`${JSON.stringify(view)}|${problem ? 'p' : ''}|${hist.length}`);

  const load = useCallback(async () => {
    const [a, p, c, j] = await Promise.all([
      listAll<Account>((o) => client.models.Account.list(o)),
      listAll<Person>((o) => client.models.Person.list(o)),
      listAll<Charge>((o) => client.models.Charge.list(o)),
      listAll<Project>((o) => client.models.Project.list(o)),
    ]);
    const everyone = p.map(mapPerson).filter((x): x is Per => !!x);
    setAccounts(a.map(mapAccount).filter((x): x is Acc => !!x));
    setPeople(everyone);
    setCharges(c.map(mapCharge).filter((x): x is Chg => !!x));
    const list = j.map(mapProject).filter((x): x is Proj => !!x);
    projectsRef.current = list;
    setProjects(list);
    // With a single project there is nothing to choose: go straight in.
    const live = list.filter((x) => !x.archived);
    setProjectId((cur) => (cur && list.some((x) => x.id === cur) ? cur : live.length === 1 ? live[0].id : null));
    return { people: everyone, projects: list, charges: c.map(mapCharge).filter((x): x is Chg => !!x) };
  }, []);

  const firstView = (): View => (projectsRef.current.filter((x) => !x.archived).length === 1 ? { id: 'home' } : { id: 'projects' });

  // The NFC keychain opens the app on /?l=<code>. It is read once, here, and resolved with the people just loaded.
  const tapCode = useRef<string | null>(codeFromAddress(location.pathname, location.search));

  /** First screen after the data arrives: the person of a tapped keychain, or the usual start. */
  function openFirst(d: { people: Per[]; projects: Proj[]; charges: Chg[] }) {
    const code = tapCode.current;
    tapCode.current = null;
    // The keychain tap wins: the guide must never catch that entry.
    if (!code) {
      // First start only: a new user sees the guide instead of the project list.
      let seen = false;
      try { seen = localStorage.getItem('cb-bienvenida') === '1'; } catch { /* private mode */ }
      setView((v) => (v.id === 'loading' ? (seen ? firstView() : { id: 'guia', paso: 0 }) : v));
      return;
    }
    // The code does not stay in the address bar (history, screenshots, a refresh that would reopen it).
    const clean = new URL(location.href);
    clean.searchParams.delete(KEY_PARAM);
    if (clean.pathname.startsWith('/llavero')) clean.pathname = '/';
    history.replaceState(null, '', clean);

    const tap = resolveTap(d.people, code);
    setProblem(null);
    setFormError('');
    if (tap.kind === 'unknown') { setHist([]); setView({ id: 'key-tap', kind: 'unknown' }); return; }
    // Rows from before projects existed belong to the oldest project.
    const oldest = [...d.projects].sort((x, y) => (x.createdAt ?? '').localeCompare(y.createdAt ?? ''))[0]?.id ?? null;
    const pid = tap.person.projectId ?? oldest;
    if (pid) setProjectId(pid);
    setHist([{ id: 'home' }]);
    if (tap.kind === 'ok') {
      setNote(`Llavero de ${tap.person.name.split(' ')[0]}.`);
      const personView: View = { id: 'person', personId: tap.person.id, page: 0 };
      // In a group with exactly one thing to pay, the keychain opens that charge. With several, she chooses.
      const proj = d.projects.find((x) => x.id === pid);
      const only = proj ? tapCharge(proj.plans, { ...tap.person, joinedAt: tap.person.regAt ?? tap.person.createdAt }, d.charges, todayMx(Date.now())) : '';
      if (only) {
        setHist([{ id: 'home' }, personView]);
        setView({ id: 'charge', chargeId: only });
      } else setView(personView);
    } else {
      setView({ id: 'key-tap', kind: tap.kind, personId: tap.person.id });
    }
  }

  useEffect(() => {
    let alive = true;
    load()
      .then((d) => { if (alive) openFirst(d); })
      .catch(() => {
        if (!alive) return;
        retryRef.current = () => {
          setProblem(null);
          setView({ id: 'loading' });
          load().then((d) => openFirst(d)).catch(() => {
            setView({ id: 'home' });
            setProblem({ title: 'No se pudieron leer tus datos', detail: 'Revisa tu conexión e inténtalo de nuevo.' });
          });
        };
        setView({ id: 'home' });
        setProblem({ title: 'No se pudieron leer tus datos', detail: 'Revisa tu conexión e inténtalo de nuevo.' });
      });
    const t = setInterval(() => { load().catch(() => { /* the next try will show it */ }); }, 8000);
    return () => { alive = false; clearInterval(t); };
  }, [load]);

  useEffect(() => {
    if (view.id !== 'wait' && view.id !== 'qr') return;
    const c = charges.find((x) => x.id === view.chargeId);
    if (c && chargeKind(c) === 'paid') setView({ id: 'paid', chargeId: c.id });
  }, [charges, view]);

  useEffect(() => {
    if (view.id === 'paid') feedback('ok');
  }, [view]);

  // Sprint 5 L4 (voz guía): con la voz encendida, cada pantalla se explica sola al abrirse.
  // Solo habla; el botón "Escuchar" (ui.tsx) es el que repite la pantalla sin encender la guía.
  const lastSpoken = useRef('');
  useEffect(() => {
    const t = window.setTimeout(() => {
      // While someone helps to set up, the full view is shown and there are no voice buttons: stay quiet.
      if (!getA11y().voice || ayuda) return;
      const text = guionActual();
      if (!text || text === lastSpoken.current) return;
      lastSpoken.current = text;
      speak(text);
    }, 180);
    return () => window.clearTimeout(t);
  }, [view]);

  useEffect(() => {
    if (problem) feedback('error');
  }, [problem]);

  function go(next: View) {
    cancelStepUp();
    setProblem(null);
    setFormError('');
    setNote('');
    // Sprint 5 L2: en vista simplificada, una vista oculta redirige al inicio
    // en vez de abrirse (sin esto, «Atrás» podría dejar a alguien en
    // «Más opciones» o «Zona de peligro» estando en simplificada).
    if (vista === 'simplificada' && HIDDEN_IN_SIMPLE.has(next.id)) {
      setHist([]);
      setView({ id: 'home' });
      return;
    }
    if (next.id === 'home') {
      setHist([]);
      setView({ id: 'home' });
      return;
    }
    setHist((h) => [...h, viewRef.current]);
    setView(next);
  }

  function pickProject(id: string) {
    cancelStepUp();
    setProjectId(id);
    setProblem(null);
    setFormError('');
    setNote('');
    setHist([]);
    setView({ id: 'home' });
  }

  function back() {
    cancelStepUp();
    if (menu) { setMenu(false); return; }
    if (guard.asking) { guard.stay(); return; }
    if (problem) { setProblem(null); return; }
    // A step back inside a screen with steps keeps what was typed; only leaving the screen asks.
    if (interceptRef.current?.()) return;
    guard.guard(goBack);
  }

  function goBack() {
    setFormError('');
    setNote('');
    setHist((h) => {
      const prev = h[h.length - 1];
      if (prev) setView(prev);
      return h.slice(0, -1);
    });
  }

  // The browser's back arrow follows the app's own screens: each screen the app opens adds a browser history entry,
  // and going back with the arrow does what the bar's "Atrás" does (including asking before losing a form).
  const depth = useRef(0);
  const ignorePop = useRef(false);
  const backNow = useRef(back);
  backNow.current = back;
  const [, resync] = useState(0);
  useEffect(() => {
    history.replaceState({ cb: 0 }, '');
    const onPop = (e: PopStateEvent) => {
      if (ignorePop.current) { ignorePop.current = false; return; }
      const to = typeof e.state?.cb === 'number' ? e.state.cb : 0;
      if (to > depth.current) { ignorePop.current = true; history.go(depth.current - to); return; } // "forward" is not supported
      depth.current = to;
      backNow.current(); // may be refused (a form asks first): the next render puts the entry back
      resync((n) => n + 1);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  useEffect(() => {
    const len = hist.length;
    if (len > depth.current) {
      for (let i = depth.current + 1; i <= len; i++) history.pushState({ cb: i }, '');
      depth.current = len;
    } else if (len < depth.current) {
      ignorePop.current = true;
      const by = depth.current - len;
      depth.current = len;
      history.go(-by);
      setTimeout(() => { ignorePop.current = false; }, 500); // in case the browser never answers
    }
  });

  function land(next: View, message: string) {
    cancelStepUp();
    setProblem(null);
    setFormError('');
    setNote(message);
    setHist([{ id: 'home' }]);
    setView(next);
  }

  /** The error of a backend call, with the real reason when the backend gave one. */
  const failed = (errors?: readonly { message?: string }[] | null) => new Error(errors?.[0]?.message || 'backend');

  async function run(task: () => Promise<void>, done?: () => void, topic: Topic = 'charge', onFail?: (e: Error) => void) {
    // The ref decides: the state above is still false until the next render, so two taps in the
    // same tick would both get through on the state alone.
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setFormError('');
    try {
      // A call that never answers must not leave the button on "Un momento…" forever: after 30 s it fails, with "Intentar de nuevo".
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error('timeout')), 30_000); });
      try { await Promise.race([task(), timeout]); } finally { clearTimeout(timer); }
      done?.();
    } catch (e) {
      const err = e instanceof Error ? e : new Error(String(e));
      const again = () => { void run(task, done, topic, onFail); };
      retryRef.current = again;
      // A caller that handles its own failure (staying on its screen, with its data intact)
      // gets the error instead of the generic error screen, which would unmount the screen.
      if (onFail) { onFail(err); return; }
      setProblem(explainProblem(err.message, topic));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  /**
   * Runs a task behind the step-up (see stepUp.ts): the same arguments as run(), plus the short
   * phrase the dialog shows ("eliminar la cuenta"). The task only runs after Cognito accepted a
   * fresh code — or at once, when a step-up passed in the last ten minutes.
   */
  function runSensitive(label: string, task: () => Promise<void>, done?: () => void, topic: Topic = 'charge', onFail?: (e: Error) => void) {
    requestStepUp(label, () => { void run(task, done, topic, onFail); });
  }

  /** Checks whether the vaquita of the pending creation actually exists, and lands on it when it does. */
  function checkCreate() {
    const key = createKeyRef.current;
    if (!key || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<CreateCheck>((_, no) => { timer = setTimeout(() => no(new Error('timeout')), 30_000); });
    void Promise.race([checkProjectCreated(projectStore, key), timeout])
      .then((found) => {
        if (found === 'found') {
          createKeyRef.current = null;
          setCreatePending(false);
          void load().catch(() => undefined).then(() => { setProjectId(key); land({ id: 'vaquita' }, 'Listo. Tu vaquita ya estaba creada.'); });
        } else if (found === 'not-found') {
          createKeyRef.current = null;
          setCreatePending(false);
          setFormError('No se creó la vaquita. Tus datos siguen aquí; inténtalo de nuevo cuando quieras.');
        }
        // 'unknown': it stays pending, and the card keeps offering to check.
      })
      .catch(() => { /* timeout: it stays pending */ })
      .finally(() => { clearTimeout(timer); busyRef.current = false; setBusy(false); });
  }

  function openPerson(personId: string) {
    // With exactly one thing to pay, go straight to "how do they pay"; otherwise show the person's page.
    const one = onlyPending(project?.plans ?? [], personId, charges, thisMonth(), [...accounts.map((x) => x.id), CASH_ONLY]);
    const person = people.find((x) => x.id === personId);
    if (one && 'charge' in one) { go({ id: 'charge', chargeId: one.charge.id }); return; }
    if (one && person) { createCharge(personId, one.due.plan.concept, one.due.plan.amount, one.due.plan.accountId, one.due.confirms); return; }
    go({ id: 'person', personId, page: 0 });
  }

  function createCharge(personId: string, concept: string, amount: number, accountId: string, confirmsPlace: boolean) {
    const person = people.find((x) => x.id === personId);
    if (!person) return;
    if (!(amount > 0)) { setFormError('Escribe cuánto vas a cobrar, un monto mayor a $0.'); return; }
    if (!accountId) { setFormError('Elige la cuenta.'); return; }
    void run(async () => {
      const created = await client.models.Charge.create({
        personId: person.id,
        personName: person.name,
        tel: person.tel,
        accountId,
        concept: concept.trim() || 'Cuota',
        amount,
        month: thisMonth(),
        status: 'PENDING',
        confirmsPlace,
        projectId: project?.id,
      });
      if (created.errors?.length || !created.data?.id) throw new Error('create');
      await load();
      go({ id: 'charge', chargeId: created.data.id });
    });
  }

  async function makeGroupLink(id: string, title: string, plans: Plan[]): Promise<string> {
    const rows = await listAll<Schema['Share']['type']>((o) => client.models.Share.list(o));
    const found = existingGroupLink(rows, id, Date.now(), shareUrl);
    if (found) return found;
    const token = newToken(16);
    const short = !__ENV__ && (await shortLinksWork(location.origin));
    if (!short && !shareUrl) throw new Error('share');
    const link = shareLink({ short, origin: location.origin, shareUrl, token });
    const r = await client.models.Share.create({
      token,
      kind: 'GROUP',
      title,
      description: 'Quién ya pagó y el enlace de cada quien.',
      image: await QRCode.toDataURL(link, { margin: 1, width: 280 }),
      projectId: id,
      base: short ? location.origin : undefined,
      expiresAt: groupLinkExpiry(plans, Date.now()),
    });
    if (r.errors?.length) throw new Error('share');
    return link;
  }

  function groupLink(): Promise<string> {
    if (!project) return Promise.reject(new Error('share'));
    const { id } = project;
    let made = groupLinks.current.get(id);
    if (!made) {
      made = makeGroupLink(id, project.vaquita?.name || project.name || 'La vaquita', project.plans);
      groupLinks.current.set(id, made);
      made.catch(() => groupLinks.current.delete(id));
    }
    return made;
  }

  /** Sends this project's money to another account: the project, its plans and the charges not yet sent. */
  function moveProjectTo(accountId: string) {
    if (!project) return;
    const moved = moveToAccount(project, charges, accounts, accountId);
    void run(async () => {
      for (const id of moved.chargeIds) {
        const r = await client.models.Charge.update({ id, accountId });
        if (r.errors?.length) throw new Error('charge');
      }
      // The project last: if something above failed, the notice and its button are still there to try again.
      const r = await client.models.Project.update({ id: project.id, accountId, ...(project.plans.length ? { plansJson: serializePlans(moved.plans) } : {}) });
      if (r.errors?.length) throw new Error('project');
      await load();
    }, () => setNote('Listo. El dinero de este proyecto llegará a esa cuenta.'));
  }

  const inProject = !!project && !['loading', 'projects', 'settings', 'new-project', 'key-tap'].includes(view.id);

  // In a group with a monthly fee the charges write themselves. The scheduled job does it too; doing it here
  // means a person added by hand shows what they owe at once. Each id is tried once per visit.
  const triedCharges = useRef(new Set<string>());

  // The test account for the judges can fill itself with made-up projects (see sampleData.ts).
  const [sampleSeed, setSampleSeed] = useState('');
  useEffect(() => {
    let alive = true;
    fetchUserAttributes()
      .then((u) => { if (alive && u.email?.toLowerCase() === SAMPLE_USER && u.sub) setSampleSeed(u.sub.slice(0, 8)); })
      .catch(() => { /* without it the button just does not show */ });
    return () => { alive = false; };
  }, []);

  /** Writes what is missing of the example data; what already exists is left as it is. */
  function loadSample() {
    const account = accounts.find((a) => a.codiStatus === 'ACTIVE')?.id;
    if (!account) return;
    void run(async () => {
      const data = sampleData(todayMx(Date.now()), new Date().toISOString(), account, sampleSeed);
      const [ps, pe, cs] = await Promise.all([
        listAll<Project>((o) => client.models.Project.list(o)),
        listAll<Person>((o) => client.models.Person.list(o)),
        listAll<Charge>((o) => client.models.Charge.list(o)),
      ]);
      const have = new Set([...ps, ...pe, ...cs].map((x) => x.id));
      const jobs = [
        ...data.projects.filter((x) => !have.has(x.id)).map((x) => () => client.models.Project.create({ ...x, token: newToken() })),
        ...data.people.filter((x) => !have.has(x.id)).map((x) => () => client.models.Person.create(x)),
        ...data.charges.filter((x) => !have.has(x.id)).map((x) => () => client.models.Charge.create(x)),
      ];
      for (let i = 0; i < jobs.length; i += 10) {
        const rs = await Promise.all(jobs.slice(i, i + 10).map((job) => job()));
        if (rs.some((r) => r.errors?.length)) throw new Error('sample');
      }
      await load();
    }, () => { setProjectId(null); setHist([]); setView({ id: 'projects' }); setNote('Listo. Ya están los datos de ejemplo.'); });
  }
  useEffect(() => {
    if (!project || project.archived || !groupPlan(project.plans)) return;
    const members = people.filter((x) => x.projectId === project.id).map((x) => ({ ...x, joinedAt: x.regAt ?? x.createdAt }));
    const rows = missingCharges(project.plans, members, charges, todayMx(Date.now())).filter((r) => !triedCharges.current.has(r.id));
    if (!rows.length) return;
    for (const r of rows) triedCharges.current.add(r.id);
    void (async () => {
      // A refused create means another writer made it first; the reload shows whatever is there.
      for (const r of rows) await client.models.Charge.create({ ...r, status: 'PENDING', projectId: project.id });
      await load();
    })().catch(() => { /* offline: the scheduled job writes them */ });
  }, [project, people, charges, load]);

  /** Adds a person by hand. In a vaquita split by a total it also recalculates what everyone pays (see addToVaquita.ts). */
  /** The first check, with what this screen knows: in a vaquita with a total, one more person changes what everyone pays. */
  function firstCheck(force?: boolean) {
    return planAddPerson(project?.vaquita ?? null, charges, Date.now(), people.filter((x) => x.projectId === project?.id && takesPlaceByStatus(x.status)).length, { force });
  }

  /** The account that receives a vaquita's charges: the project's own, or the active one for projects made before it was saved. */
  function chargeAccountId(): string {
    return accounts.find((x) => x.codiStatus === 'ACTIVE')?.id ?? '';
  }

  /** Saves one person and, in a vaquita with a total, recalculates it. Gives back why it was refused, or the summary. */
  async function addOne(input: NewPerson, taken: string[], first: AddPlan): Promise<{ refused: string; summary: string }> {
    const tel = input.tel.replace(/\D/g, '');
    let summary = '';
    {
      // Read the vaquita and its charges again: another phone may have paid or sent a code a moment ago.
      let plan: AddPlan = first;
      let inList = 0;
      let projectRow: Schema['Project']['type'] | null = null;
      if (project?.vaquita) {
        const fresh = await client.models.Project.get({ id: project.id });
        if (fresh.errors?.length || !fresh.data) throw new Error('project');
        projectRow = fresh.data;
        const rows = (await listAll<Schema['Charge']['type']>((o) => client.models.Charge.list(o))).filter((x) => x.projectId === project.id);
        inList = (await listAll<Schema['Person']['type']>((o) => client.models.Person.list(o))).filter((x) => x.projectId === project.id && takesPlaceByStatus(x.status)).length;
        plan = planAddPerson(parseVaquita(fresh.data.vaquitaJson), rows, Date.now(), inList, { force: input.force });
        if (!plan.ok) return { refused: whyNotAdd(plan, untilWords), summary: '' };
        // Older projects may have no account saved: use the active one, and never say "to each one $X" without making the charge.
        if (plan.vaquita && plan.rows.length && !(projectRow.accountId || chargeAccountId())) {
          return { refused: 'Tu cuenta todavía no está activa en Pey. Revísala antes de agregar personas.', summary: '' };
        }
      }
      // A photo is only kept with permission (asked in the form); otherwise a drawing nobody else in the project has.
      const emblem = input.photo
        ? undefined
        : input.emblem || pickEmblems(taken, 1)[0]?.id;
      if (emblem) taken.push(emblem);
      const r = await client.models.Person.create({
        name: input.name.trim(),
        tel,
        via: 'MANUAL',
        status: 'ENROLLED',
        heldOn: new Date().toISOString(),
        projectId: project?.id,
        ...(input.photo ? { photo: input.photo, photoConsent: true } : { emblem }),
        helpers: input.helpers.map((h) => h.tel),
        helperNames: input.helpers.map((h) => h.name),
        helperRels: input.helpers.map((h) => h.rel),
        sendTo: input.sendTo || input.helpers[0]?.tel || tel, // with no helper, codes go to the person
        consentShared: input.consentShared,
        ...(input.self ? { self: true } : {}),
      });
      if (r.errors?.length || !r.data?.id) throw new Error('person');
      if (plan.ok && plan.vaquita && projectRow && (plan.rows.length || plan.changes.length || plan.vaquita.heads !== parseVaquita(projectRow.vaquitaJson)?.heads)) {
        const made: string[] = [];
        try {
          // New person's charges first, then the new amounts of the others, and the vaquita itself last.
          const chargeAccount = projectRow.accountId || chargeAccountId();
          if (chargeAccount) {
            for (const row of plan.rows) {
              const c = await client.models.Charge.create({
                ...row, personId: r.data.id, personName: input.name.trim(), tel, accountId: chargeAccount, status: 'PENDING', projectId: projectRow.id,
              });
              if (c.errors?.length || !c.data?.id) throw new Error('charge');
              made.push(c.data.id);
            }
          }
          for (const ch of plan.changes) {
            // A code that was still valid is cleared with the new amount, so the next one asked for has the right amount.
            const u = await client.models.Charge.update({ id: ch.id, amount: ch.amount, ...(plan.resetCodes.includes(ch.id) ? { qrImage: null, qrLock: null } : {}) });
            if (u.errors?.length) throw new Error('charge');
          }
          const grew = plan.vaquita.signupUntil && !plan.vaquita.closedAt ? {} : { capacity: Math.max(plan.vaquita.heads, projectRow.capacity) };
          const p = await client.models.Project.update({ id: projectRow.id, vaquitaJson: JSON.stringify(plan.vaquita), ...grew, ...(projectRow.accountId ? {} : { accountId: chargeAccount }) });
          if (p.errors?.length) throw new Error('project');
          summary = plan.vaquita.signupUntil && !plan.vaquita.closedAt
            ? ''
            : !plan.changes.length && plan.vaquita.heads === parseVaquita(projectRow.vaquitaJson)?.heads
              ? ` Ya van ${inList + 1} de ${plan.vaquita.heads} y a cada quien le toca ${pesos(plan.vaquita.each)}.`
            : ` Ahora son ${plan.vaquita.heads} y a cada quien le toca ${pesos(plan.vaquita.each)}.${plan.resetCodes.length ? ' Los códigos de pago anteriores se reemplazaron: avisa que usen el enlace nuevo.' : ''}`;
        } catch (e) {
          // Without its charges the person could not pay: undo what was made, so adding them can be tried again.
          for (const id of made) await client.models.Charge.delete({ id });
          await client.models.Person.delete({ id: r.data.id });
          throw e;
        }
      }
    }
    return { refused: '', summary };
  }

  function addPerson(input: NewPerson) {
    const tel = input.tel.replace(/\D/g, '');
    if (tel.length !== 10) { setFormError('El WhatsApp debe tener 10 números.'); return; }
    const first = firstCheck(input.force);
    if (!first.ok) {
      // Payment codes still valid: the organizer decides whether to recalculate anyway.
      if (first.reason === 'sent') setWarnAdd({ input, count: first.count ?? 1, until: first.until });
      else setFormError(whyNotAdd(first, untilWords));
      return;
    }
    let result = { refused: '', summary: '' };
    void run(async () => {
      result = await addOne(input, people.filter((x) => x.status !== 'RELEASED').map((x) => x.emblem ?? ''), first);
      await load();
    }, () => {
      if (result.refused) { setFormError(result.refused); return; }
      if (input.self) land({ id: 'vaquita' }, `Listo, ya estás en la vaquita.${result.summary}`);
      else land({ id: 'people' }, `Persona guardada.${result.summary}`);
    });
  }

  /** Several people at once, from the ones already signed up in other vaquitas. Each gets a drawing nobody here has. */
  function addMany(list: NewPerson[], force?: boolean) {
    if (!list.length) return;
    const first = firstCheck(force);
    if (!first.ok) {
      if (first.reason === 'sent') setWarnAdd({ many: list, count: first.count ?? 1, until: first.until });
      else setFormError(whyNotAdd(first, untilWords));
      return;
    }
    let added = 0;
    let stopped = '';
    let summary = '';
    void run(async () => {
      const taken = people.filter((x) => x.status !== 'RELEASED').map((x) => x.emblem ?? '');
      for (const one of list) {
        const r = await addOne({ ...one, force }, taken, first);
        if (r.refused) { stopped = r.refused; break; }
        added++;
        summary = r.summary;
      }
      await load(); // what was saved stays, even when the loop stopped
    }, () => {
      if (stopped) { setFormError(added ? `Se sumaron ${added}. Luego: ${stopped}` : stopped); return; }
      land({ id: 'people' }, `Se sumaron ${added} ${added === 1 ? 'persona' : 'personas'}.${summary}`);
    });
  }

  // People who already signed up in another vaquita and are not in this one yet (by WhatsApp), to add them in bulk.
  const suggestions = useMemo(() => {
    const here = new Set(people.filter((x) => x.status !== 'RELEASED').map((x) => x.tel));
    const seen = new Set<string>();
    return allPeople
      .filter((x) => x.projectId && x.projectId !== project?.id && x.status !== 'RELEASED' && x.status !== 'WAITLIST' && !x.self)
      .filter((x) => !here.has(x.tel) && !seen.has(x.tel) && !!seen.add(x.tel))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [allPeople, people, project?.id]);

  return (
    <Shell
      bar={inProject ? <ProjectBar project={project!} projects={projects} open={menu} onToggle={() => setMenu(!menu)} /> : undefined}
      canBack={(hist.length > 0 || menu) && view.id !== 'loading'}
      onBack={back}
      onHome={project && view.id !== 'loading' && view.id !== 'projects' && (view.id !== 'home' || !!problem) ? () => guard.guard(() => go({ id: 'home' })) : undefined}
      onCharge={project && (accounts.length || project.plans.some((x) => x.accountId === CASH_ONLY)) && people.length && !['loading', 'projects', 'home', 'who'].includes(view.id) ? () => guard.guard(() => land({ id: 'who', page: 0 }, '')) : undefined}
      onHelp={() => go({ id: 'guia', paso: 0, repaso: true })}
      vista={vista}
      onVista={view.id === 'loading' || view.id === 'guia' ? undefined : changeVista}
      note={note}
    >
      {menu && inProject ? (
        <ProjectMenu
          project={project!}
          projects={projects}
          onPick={(id) => { setMenu(false); guard.guard(() => pickProject(id)); }}
          onAll={() => { setMenu(false); guard.guard(() => go({ id: 'projects' })); }}
          onIcon={(icon) => {
            setMenu(false);
            void run(async () => {
              const r = await client.models.Project.update({ id: project!.id, icon });
              if (r.errors?.length) throw new Error('project');
              await load();
            }, () => setNote('Listo. Se cambió el dibujo.'));
          }}
        />
      ) : null}
      {/* The screen stays mounted under the menu, so nothing typed is lost by opening it. */}
      {/* The step-up dialog asks for the code before a sensitive action runs; the screens below stay hidden meanwhile. */}
      {stepUpDialog}
      {warnAdd ? (
        <section className="stack">
          <h1>Hay códigos de pago vigentes</h1>
          <Alert>{sentWarning(warnAdd.count)}</Alert>
          <Choice danger label="Recalcular y sumar de todos modos" hint="Reemplaza los códigos con el monto nuevo" onClick={() => { const w = warnAdd; setWarnAdd(null); if (w.many) addMany(w.many, true); else if (w.input) addPerson({ ...w.input, force: true }); }} />
          <Choice primary label="Mejor esperar" hint={warnAdd.until ? `Los códigos caducan ${untilWords(warnAdd.until)}` : 'Hasta que caduquen los códigos'} onClick={() => setWarnAdd(null)} />
        </section>
      ) : null}
      <div hidden={(menu && inProject) || !!warnAdd || stepUpPending}>
      {ayuda && vista === 'completa' ? <AyudaBanner onFin={() => { setAyuda(false); setVista('simplificada'); setHist([]); setView({ id: 'home' }); setNote('Vista guiada activada.'); }} /> : null}
      {inProject && ['home', 'vaquita', 'reg-qr'].includes(view.id) ? (
        <AccountNotice project={project!} accounts={accounts} busy={busy} simple={vista === 'simplificada'} onUse={moveProjectTo} onAccounts={() => go({ id: 'accounts', page: 0 })} />
      ) : null}
      <LeaveGuard guard={guard}>
        <Stage
          view={view}
          busy={busy}
          formError={formError}
          accounts={accounts}
          people={people}
          charges={charges}
          project={project}
          projects={projects}
          totals={totals}
          signOut={signOut}
          problem={problem}
          vista={vista}
          onAyuda={(to) => { stopSpeak(); setAyuda(true); setVista('completa'); setHist([]); setView(to); }}
          onView={go}
          // Guide (Punto 6): changing steps replaces the view instead of stacking history,
          // so «Volver» in review goes back to the screen where «?» was tapped.
          onGuiaPaso={(paso, repaso) => setView({ id: 'guia', paso, ...(repaso ? { repaso: true } : {}) })}
          onGuiaEmpezar={() => { setHist([]); setVista(loadVista()); reloadA11y(); setView(firstView()); }}
          onGuiaVolver={() => { setVista(loadVista()); reloadA11y(); goBack(); }}
          onReset={(next) => {
            setProblem(null);
            setFormError('');
            setNote('');
            setHist(next.id === 'home' ? [] : [{ id: 'home' }]);
            setView(next);
          }}
          onOpenPerson={openPerson}
          onRetry={() => retryRef.current?.()}
          onDismiss={() => setProblem(null)}
          onInterceptBack={(fn) => { interceptRef.current = fn; }}
          onAddPerson={addPerson}
          onAddMany={(list) => addMany(list)}
          suggestions={suggestions}
          onAddAccount={(input) => {
            let newAccountId = '';
            const clabe = input.clabe.replace(/\D/g, '');
            if (clabe.length !== 18) { setFormError('La CLABE debe tener 18 números.'); return; }
            if (!isValidClabe(clabe)) { setFormError('Revisa la CLABE: algún número no coincide. Cópiala otra vez de tu banco.'); return; }
            if (!input.alias.trim() || !input.legalName.trim()) { setFormError('Escribe el nombre corto y el nombre de quien es la cuenta.'); return; }
            runSensitive('guardar la cuenta', async () => {
              const ok = await client.mutations.peyAction({ action: 'checkClabe', id: clabe });
              if (ok.errors?.length) throw failed(ok.errors);
              if (ok.data !== 'OK') throw new Error('Clabe not authorized');
              const made = await client.models.Account.create({
                alias: input.alias.trim(),
                legalName: input.legalName.trim(),
                clabe,
                entity: input.entity,
              });
              if (made.errors?.length || !made.data?.id) throw new Error('account');
              newAccountId = made.data.id;
              await load();
            // Next: register it with Pey and check that it is active; only then can a vaquita be created.
            }, () => land({ id: 'account', accountId: newAccountId }, 'Cuenta guardada. Ahora regístrala para cobrar y revisa que esté lista.'), 'account');
          }}
          onCreateCharge={createCharge}
          onSavePicture={(personId, input) => {
            if (!input.photo && !input.emblem) { setFormError('Elige un dibujo o una foto.'); return; }
            if (people.find((x) => x.id === personId)?.keyCode) { setFormError('Ya tiene llavero: su imagen ya no se cambia.'); return; }
            void run(async () => {
              // Read the person again: a keychain may have been activated on another phone a moment ago.
              const cur = await client.models.Person.get({ id: personId });
              if (cur.errors?.length || !cur.data) throw new Error('person');
              if (cur.data.keyCode) throw new Error('keyring exists');
              const r = await client.models.Person.update({
                id: personId,
                ...(input.photo ? { photo: input.photo, photoConsent: true, emblem: null } : { emblem: input.emblem, photo: null, photoConsent: false }),
              });
              if (r.errors?.length) throw new Error('person');
              await load();
            }, () => land({ id: 'person-data', personId }, 'Listo. Se cambió su imagen.'));
          }}
          onSaveOwn={(personId, input) => {
            const person = people.find((x) => x.id === personId);
            if (!person) return;
            void run(async () => {
              const r = await client.models.Person.update({
                id: personId,
                name: input.name,
                tel: input.tel,
                // When codes went to the person's own number, they keep going there after the number is corrected.
                ...(person.sendTo === person.tel ? { sendTo: input.tel } : {}),
              });
              if (r.errors?.length) throw failed(r.errors);
              // The charges carry a copy of the name and the number: correct them too, so the next request goes to the right place.
              const mine = allCharges.filter((c) => c.personId === personId && (c.personName !== input.name || c.tel !== input.tel));
              for (let i = 0; i < mine.length; i += 10) {
                const rs = await Promise.all(mine.slice(i, i + 10).map((c) => client.models.Charge.update({ id: c.id, personName: input.name, tel: input.tel })));
                if (rs.some((x) => x.errors?.length)) throw new Error('person');
              }
              await load();
            }, () => land({ id: 'person-data', personId }, 'Listo. Se guardaron sus datos.'));
          }}
          onSaveHelpers={(personId, input) => {
            void run(async () => {
              const r = await client.models.Person.update({
                id: personId,
                helpers: input.helpers.map((h) => h.tel),
                helperNames: input.helpers.map((h) => h.name),
                helperRels: input.helpers.map((h) => h.rel),
                sendTo: input.sendTo,
                consentShared: input.consentShared,
              });
              if (r.errors?.length) throw failed(r.errors);
              await load();
            }, () => land({ id: 'person-data', personId }, 'Listo. Se guardaron sus datos.'));
          }}
          onRequest={(id, phone) => {
            void run(async () => {
              const r = await client.mutations.peyAction({ action: 'requestCodi', id, ...(phone ? { phone } : {}) });
              if (r.errors?.length) throw failed(r.errors);
              await load();
            }, () => setView({ id: 'wait', chargeId: id }));
          }}
          onLoadSample={sampleSeed ? loadSample : undefined}
          onRequestAll={async (items, progress) => {
            const result = { sent: [] as string[], limited: false };
            if (busyRef.current) return result;
            busyRef.current = true;
            setBusy(true);
            try {
              for (const [i, item] of items.entries()) {
                progress(i);
                // One call that never answers must not stop the rest.
                const r = await Promise.race([
                  client.mutations.peyAction({ action: 'requestCodi', id: item.chargeId, phone: item.phone }),
                  new Promise<null>((done) => setTimeout(() => done(null), 30_000)),
                ]).catch(() => null);
                if (r && !r.errors?.length) result.sent.push(item.chargeId);
                else if (r?.errors?.some((e) => e.message.includes('Demasiados'))) { result.limited = true; break; }
              }
              await load().catch(() => undefined);
            } finally {
              busyRef.current = false;
              setBusy(false);
            }
            return result;
          }}
          onShowQr={(id) => {
            void run(async () => {
              const r = await client.mutations.peyAction({ action: 'requestQr', id });
              if (r.errors?.length) throw failed(r.errors);
              if (!r.data) throw new Error('qr');
              const parsed = JSON.parse(r.data) as { qrImage?: string | null };
              if (!parsed.qrImage) throw new Error('qr');
              await load();
              setView({ id: 'qr', chargeId: id, img: parsed.qrImage });
            });
          }}
          onEditCharge={(id, concept, amount) => {
            const current = charges.find((x) => x.id === id);
            if (!current) return;
            if (!canEditCharge(chargeLock(current))) { setFormError('Este cobro ya se mandó a pagar y todavía no caduca.'); return; }
            if (!(amount > 0)) { setFormError('Escribe cuánto vas a cobrar, un monto mayor a $0.'); return; }
            if (!concept.trim()) { setFormError('Escribe para qué es.'); return; }
            void run(async () => {
              // Read it again from the database: another phone may have sent it to pay a moment ago.
              const cur = await client.models.Charge.get({ id });
              if (cur.errors?.length || !cur.data) throw new Error('charge');
              if (!canEditCharge(chargeLock(cur.data))) throw new Error('charge locked');
              // The old code stays linked on purpose: if it is paid anyway, the payment is found and recorded with its real amount.
              const r = await client.models.Charge.update({ id, concept: concept.trim(), amount });
              if (r.errors?.length) throw new Error('charge');
              await load();
            }, () => land({ id: 'charge', chargeId: id }, lockWasExpired(current) ? 'Listo. Se corrigió el cobro. Hay que mandar un código nuevo.' : 'Listo. Se corrigió el cobro.'));
          }}
          onCash={(id) => {
            let already = false;
            void run(async () => {
              // Read it again: the CoDi payment may have arrived a moment ago.
              let cur = await client.models.Charge.get({ id });
              if (cur.errors?.length || !cur.data) throw new Error('cash');
              if (cur.data.status !== 'PAID' && cur.data.transactionId) {
                // A code was sent: ask Pey first. If Pey cannot answer, the cash is still written down.
                const asked = await client.mutations.peyAction({ action: 'checkCharge', id }).catch(() => null);
                if (asked?.data === 'PAID') cur = await client.models.Charge.get({ id });
              }
              already = cur.data?.status === 'PAID';
              if (!already) {
                const r = await client.models.Charge.update({ id, status: 'PAID', via: 'CASH', paidAt: new Date().toISOString() });
                if (r.errors?.length) throw new Error('cash');
              }
              await load();
            }, () => { setView({ id: 'paid', chargeId: id }); if (already) setNote('Ese cobro ya estaba pagado. No se anotó otra vez.'); });
          }}
          onUndoCash={(id, reason: UndoReason) => {
            let stillPaid = false;
            void run(async () => {
              const cur = await client.models.Charge.get({ id });
              if (cur.errors?.length || !cur.data) throw new Error('undo');
              const patch = undoCash(cur.data, reason);
              stillPaid = !patch || patch.status === 'PAID';
              if (patch) {
                const r = await client.models.Charge.update({ id, ...patch });
                if (r.errors?.length) throw new Error('undo');
              }
              await load();
            }, () => land(stillPaid ? { id: 'paid', chargeId: id } : { id: 'charge', chargeId: id }, 'Listo. Se quitó el efectivo y quedó anotado.'));
          }}
          onSettleExtra={(id) => {
            void run(async () => {
              const r = await client.models.Charge.update({ id, extraSettledAt: new Date().toISOString() });
              if (r.errors?.length) throw new Error('extra');
              await load();
            }, () => setNote('Listo. Anotado como resuelto.'));
          }}
          onRegister={(id) => {
            void run(async () => {
              const r = await client.mutations.peyAction({ action: 'registerAccount', id });
              if (r.errors?.length) throw failed(r.errors);
              await load();
            }, () => land({ id: 'account', accountId: id }, 'Listo. Ya la mandamos a revisar.'), 'account');
          }}
          onSaveProject={(input) => {
            const noLimit = input.capacity === 0 && !!groupPlan(input.plans);
            if (!noLimit && !(input.capacity >= 1 && input.capacity <= 200)) { setFormError('Escribe cuántos lugares hay, de 1 a 200.'); return; }
            if (!(input.holdDays >= 1 && input.holdDays <= 60)) { setFormError('Los días de apartado van de 1 a 60.'); return; }
            const fields = {
              name: input.name,
              capacity: input.capacity,
              holdDays: input.holdDays,
              plansJson: serializePlans(input.plans),
              monthlyAmount: null,
              monthlyConcept: null,
              accountId: null,
            };
            void run(async () => {
              const r = project
                ? await client.models.Project.update({ id: project.id, ...fields })
                : await client.models.Project.create({ ...fields, open: true, token: newToken() });
              if (r.errors?.length) throw new Error('project');
              await load();
            }, () => land({ id: 'places' }, 'Listo. Ya quedó guardado.'));
          }}
          onSendCode={async () => {
            try {
              await sendUserAttributeVerificationCode({ userAttributeKey: 'email' });
              return '';
            } catch {
              return 'No se pudo mandar el código. Intenta de nuevo en un momento.';
            }
          }}
          // Borrar todo ya verifica un código fresco del correo por su cuenta (DangerZone):
          // pedir el step-up aquí sería pedir el mismo código dos veces.
          onWipe={async (code) => {
            try {
              await confirmUserAttribute({ userAttributeKey: 'email', confirmationCode: code.trim() });
            } catch {
              return 'El código no es correcto o ya venció.';
            }
            try {
              // The code was right: delete in small groups so a long list does not flood the connection.
              // Everything of this account, not only the open project: charges, people, links and the projects (vaquitas).
              // The bank accounts stay.
              const [cs, ps, ss, js] = await Promise.all([
                listAll<Charge>((o) => client.models.Charge.list(o)),
                listAll<Person>((o) => client.models.Person.list(o)),
                listAll<Schema['Share']['type']>((o) => client.models.Share.list(o)),
                listAll<Project>((o) => client.models.Project.list(o)),
              ]);
              const jobs: (() => Promise<unknown>)[] = [
                ...cs.map((c) => () => client.models.Charge.delete({ id: c.id })),
                ...ps.map((p) => () => client.models.Person.delete({ id: p.id })),
                ...ss.map((s) => () => client.models.Share.delete({ id: s.id })),
              ];
              for (let i = 0; i < jobs.length; i += 10) await Promise.all(jobs.slice(i, i + 10).map((j) => j()));
              // Projects last: if something above failed, the vaquitas are still there to try again.
              for (let i = 0; i < js.length; i += 10) await Promise.all(js.slice(i, i + 10).map((j) => client.models.Project.delete({ id: j.id })));
              setProjectId(null);
              await load();
              land({ id: 'projects' }, 'Listo. Se borraron las vaquitas, las personas y los cobros.');
              return '';
            } catch {
              await load();
              return 'No se pudo borrar todo. Intenta de nuevo.';
            }
          }}
          onPickProject={pickProject}
          onCreateProject={(input) => {
            // A signup with a time limit has no people yet; otherwise the amount and the people are typed in.
            const built = input.signupHours
              ? buildOpenVaquita({
                  name: input.name, total: input.total, each: input.each, until: new Date(Date.now() + input.signupHours * 3_600_000).toISOString(),
                  mode: input.mode, cadence: input.cadence, periods: input.periods, start: input.start,
                })
              : (!Number.isInteger(input.heads) || input.heads < 2 || input.heads > MAX_HEADS
                ? { ok: false as const, error: `Escribe cuántas personas son: un número entero de 2 a ${MAX_HEADS}.` }
                : buildVaquita(input));
            if (!built.ok) { setFormError(built.error); return; }
            const account = accountForNewProject(accounts)?.id ?? '';
            if (!account) { setFormError('Primero agrega la cuenta donde recibes el dinero.'); return; }
            // The key is the project's id, chosen here: a retry (or a second tap) with the same key
            // checks first, so it never makes a second vaquita (see createProject.ts).
            const key = createKeyRef.current ?? (createKeyRef.current = newCreateKey());
            const projectInput: ProjectCreateInput = {
              id: key,
              name: built.vaquita.name,
              capacity: input.signupHours ? MAX_HEADS : built.vaquita.heads,
              holdDays: 5,
              open: true,
              token: newToken(),
              vaquitaJson: JSON.stringify(built.vaquita),
              accountId: account,
            };
            let outcome: CreateOutcome = 'failed';
            void run(async () => {
              outcome = await createProjectOnce(projectStore, projectInput);
              if (outcome !== 'created') throw new Error(`create:${outcome}`);
              await load();
              setProjectId(key);
            }, () => {
              createKeyRef.current = null;
              setCreatePending(false);
              land({ id: 'vaquita' }, input.signupHours ? 'Listo. Manda el enlace o el QR para que se apunten.' : 'Listo. Ya puedes compartir el enlace.');
            }, 'charge', (e) => {
              // The failure stays on the review card, with the form intact: the generic error
              // screen would unmount the form and lose what was typed.
              if (outcome === 'created') {
                // It was created, only the reload failed: go to it; the list refreshes by itself.
                createKeyRef.current = null;
                setCreatePending(false);
                setProjectId(key);
                land({ id: 'vaquita' }, 'Tu vaquita se creó. La lista se actualiza sola en un momento.');
                return;
              }
              if (e.message === 'timeout' || outcome === 'pending') {
                // It may have landed anyway: keep the key and ask the person to check before trying again.
                setCreatePending(true);
                return;
              }
              createKeyRef.current = null;
              setCreatePending(false);
              setFormError('No se creó la vaquita. Tus datos siguen aquí; inténtalo de nuevo cuando quieras.');
            });
          }}
          createPending={createPending}
          onCheckCreate={checkCreate}
          onCreateGroup={(input) => {
            const account = accountForNewProject(accounts)?.id ?? '';
            if (!account) { setFormError('Primero agrega la cuenta donde recibes el dinero.'); return; }
            const key = createKeyRef.current ?? (createKeyRef.current = newCreateKey());
            const projectInput: ProjectCreateInput = {
              id: key,
              name: input.name,
              capacity: input.capacity,
              holdDays: 5,
              open: true,
              token: newToken(),
              plansJson: serializePlans(input.plans.map((x) => ({ ...x, accountId: account }))),
              accountId: account,
            };
            void run(async () => {
              if (await createProjectOnce(projectStore, projectInput) !== 'created') throw new Error('create');
              await load();
              setProjectId(key);
            }, () => {
              createKeyRef.current = null;
              land({ id: 'reg-qr' }, 'Listo. Manda el enlace o el QR para que se apunten.');
            }, 'charge', () => {
              // The same key stays: trying again never makes a second group.
              setFormError('No pudimos confirmar que el grupo se creó. Tus datos siguen aquí; vuelve a intentarlo.');
            });
          }}
          onStartNow={(personId) => {
            const plan = groupPlan(project?.plans ?? []);
            if (!plan) return;
            const month = firstMonth(plan, todayMx(Date.now()), true);
            void run(async () => {
              const r = await client.models.Person.update({ id: personId, startMonth: month });
              if (r.errors?.length) throw new Error('person');
              await load();
            }, () => setNote('Listo. También se le cobra este mes.'));
          }}
          onSelfPaid={(id, paid) => {
            void run(async () => {
              const cur = await client.models.Charge.get({ id });
              if (cur.errors?.length || !cur.data) throw new Error('charge');
              // Only the organizer's own share can be marked this way: everyone else pays with CoDi.
              const who = await client.models.Person.get({ id: cur.data.personId });
              if (!who.data?.self) return;
              if (paid && cur.data.status !== 'PAID') {
                const u = await client.models.Charge.update({ id, status: 'PAID', via: 'CASH', paidAt: new Date().toISOString() });
                if (u.errors?.length) throw new Error('charge');
              } else if (!paid && cur.data.status === 'PAID' && cur.data.via === 'CASH') {
                const u = await client.models.Charge.update({ id, status: 'PENDING', via: null, paidAt: null });
                if (u.errors?.length) throw new Error('charge');
              }
              await load();
            }, () => setNote(paid ? 'Listo. Tu aportación quedó marcada como pagada.' : 'Listo. Quité la marca de tu aportación.'));
          }}
          onCloseSignup={(force) => {
            if (!project) return;
            const id = project.id;
            let failed = false;
            void run(async () => {
              const fresh = await client.models.Project.get({ id });
              if (fresh.errors?.length || !fresh.data) throw new Error('project');
              const store: CloseStore = {
                members: async (projectId) =>
                  (await listAll<Schema['Person']['type']>((o) => client.models.Person.list(o)))
                    .filter((x) => x.projectId === projectId && takesPlaceByStatus(x.status))
                    .map((x) => ({ id: x.id, name: x.name, tel: x.tel })),
                charged: async (projectId) =>
                  new Set((await listAll<Schema['Charge']['type']>((o) => client.models.Charge.list(o))).filter((x) => x.projectId === projectId).map((x) => x.personId)),
                addCharge: async (r) => {
                  const c = await client.models.Charge.create({ ...r, status: 'PENDING', projectId: id });
                  if (c.errors?.length) throw new Error('charge');
                },
                save: async (projectId, vaquitaJson) => {
                  const u = await client.models.Project.update({ id: projectId, vaquitaJson, open: false });
                  if (u.errors?.length) throw new Error('project');
                },
              };
              // A vaquita without its own account (older ones, or one whose account was deleted) charges to the active one.
              const accountId = fresh.data.accountId || chargeAccountId();
              const result = await closeSignup({ ...fresh.data, accountId }, store, Date.now(), { force });
              if (result === 'failed') { failed = true; return; }
              if (accountId && !fresh.data.accountId) await client.models.Project.update({ id, accountId });
              await load();
            }, () => {
              if (failed) setNote('No se pudo cerrar la lista todavía. Revisa que tengas una cuenta activa que reciba el dinero e inténtalo de nuevo.');
              else if (force) setNote('Listo. Ya se repartió entre quienes se apuntaron.');
            });
          }}
          onDeleteAccount={(id) => {
            // A charge already sent to Pey and still unpaid could be paid into this account: do not lose track of it.
            if (allCharges.some((c) => c.accountId === id && c.status !== 'PAID' && c.transactionId)) {
              setNote('Esta cuenta tiene cobros esperando pago. Espera a que paguen y vuelve a intentarlo.');
              return;
            }
            runSensitive('eliminar la cuenta', async () => {
              for (const j of projects.filter((x) => x.accountId === id)) {
                const u = await client.models.Project.update({ id: j.id, accountId: null });
                if (u.errors?.length) throw new Error('project');
              }
              const d = await client.models.Account.delete({ id });
              if (d.errors?.length) throw new Error('account');
              await load();
            }, () => land({ id: 'accounts', page: 0 }, 'Listo. La cuenta se eliminó.'));
          }}
          onGroupLink={groupLink}
          onShareLink={async ({ kind, title, description, image, projectId }) => {
            // The random token is the only secret of the link. A receipt lasts months.
            // A pay link lasts a week, but the CoDi QR inside it only lasts 24 hours (qrExpiresAt).
            // The short link (on this app's own domain) is used when the Amplify rewrite for /p/ is set up; else the long one.
            const token = newToken(16);
            // The Amplify rewrite rule is shared by every branch and points at production's function, so dev/qa always use the long link.
            const short = !__ENV__ && (await shortLinksWork(location.origin));
            if (!short && !shareUrl) throw new Error('share');
            const ttlMs = kind === 'PAY' ? PAY_SHARE_TTL_MS : (kind === 'GROUP' ? 30 : 180) * 86400000;
            const r = await client.models.Share.create({
              token, kind, title, description, image,
              projectId,
              base: short ? location.origin : undefined,
              expiresAt: new Date(Date.now() + ttlMs).toISOString(),
              qrExpiresAt: kind === 'PAY' ? new Date(Date.now() + 86400000).toISOString() : undefined,
            });
            if (r.errors?.length) throw new Error('share');
            return shareLink({ short, origin: location.origin, shareUrl, token });
          }}
          onToggleOpen={() => {
            if (!project) return;
            void run(async () => {
              const r = await client.models.Project.update({ id: project.id, open: !project.open });
              if (r.errors?.length) throw new Error('project');
              await load();
            }, () => setNote(project.open ? 'Inscripciones cerradas.' : 'Inscripciones abiertas.'));
          }}
          onArchive={(archive) => {
            if (!project) return;
            void run(async () => {
              const r = await client.models.Project.update({ id: project.id, archived: archive, ...(archive ? { open: false } : {}) });
              if (r.errors?.length) throw new Error('project');
              await load();
              if (archive) { setProjectId(null); setHist([]); setView({ id: 'projects' }); }
            }, () => setNote(archive ? 'Proyecto archivado. Lo encuentras al final de la lista.' : 'Proyecto reactivado.'));
          }}
          onDeleteProject={() => {
            if (!project) return;
            const id = project.id;
            void run(async () => {
              // Rows saved before projects existed belong to the oldest project.
              const own = (pid?: string | null) => (pid ? pid === id : id === legacyId);
              const [cs, ps, ss] = await Promise.all([
                listAll<Charge>((o) => client.models.Charge.list(o)),
                listAll<Person>((o) => client.models.Person.list(o)),
                listAll<Schema['Share']['type']>((o) => client.models.Share.list(o)),
              ]);
              const jobs: (() => Promise<unknown>)[] = [
                ...cs.filter((c) => own(c.projectId)).map((c) => () => client.models.Charge.delete({ id: c.id })),
                ...ps.filter((p) => own(p.projectId)).map((p) => () => client.models.Person.delete({ id: p.id })),
                ...ss.filter((s) => s.projectId === id).map((s) => () => client.models.Share.delete({ id: s.id })),
              ];
              for (let i = 0; i < jobs.length; i += 10) await Promise.all(jobs.slice(i, i + 10).map((j) => j()));
              // The project goes last: if something above failed, it is still there to try again.
              const r = await client.models.Project.delete({ id });
              if (r.errors?.length) throw new Error('project');
              await load();
              setProjectId(null); setHist([]); setView({ id: 'projects' });
            }, () => setNote('Proyecto borrado, con sus personas y cobros.'));
          }}
          onListLinks={async () => {
            // Only the columns the list shows: the pictures behind each link are large.
            const rows = await listAll<LinkRow>((o) => client.models.Share.list({
              ...o, selectionSet: ['id', 'kind', 'title', 'description', 'expiresAt', 'revokedAt', 'createdAt'],
            }) as unknown as Promise<{ data: LinkRow[]; nextToken?: string | null; errors?: readonly { message: string }[] }>);
            return rows;
          }}
          onRevokeLink={async (id) => {
            try {
              const r = await client.models.Share.update({ id, revokedAt: new Date().toISOString() });
              if (r.errors?.length) return 'No se pudo cancelar el enlace. Inténtalo de nuevo.';
              // A revoked group page must not be handed out again from the copy kept in memory.
              groupLinks.current.clear();
              return '';
            } catch {
              return 'No se pudo cancelar el enlace. Revisa tu conexión e inténtalo de nuevo.';
            }
          }}
          onToggleNames={() => {
            if (!project) return;
            void run(async () => {
              const r = await client.models.Project.update({ id: project.id, showNames: !project.showNames });
              if (r.errors?.length) throw new Error('project');
              await load();
            }, () => setNote(project.showNames ? 'Ya no se muestran los nombres en la página para apuntarse.' : 'Ahora se muestran los nombres en la página para apuntarse.'));
          }}
          onRotateToken={() => {
            if (!project) return;
            void run(async () => {
              const r = await client.models.Project.update({ id: project.id, token: newToken() });
              if (r.errors?.length) throw new Error('project');
              await load();
            }, () => setNote('Listo. El código anterior ya no sirve.'));
          }}
          onSeat={(personId, action) => {
            if (action === 'give' && project && isFull(people, project, charges, new Date()) && freeSpots(people, project, charges, new Date()) === 0) {
              setNote('No hay lugar libre. Libera uno primero.');
              return;
            }
            const now = new Date().toISOString();
            const patch = action === 'extend' ? { heldOn: now } : { status: 'ENROLLED' as const, heldOn: now };
            const message =
              action === 'release' ? 'Listo. Se dio de baja y su lugar está libre.'
              : action === 'extend' ? 'Listo. Se apartó más días.'
              : 'Listo. Ya tiene lugar. Ya le puedes cobrar.';
            void run(async () => {
              if (action === 'release') {
                // A person with no charges just disappears. One with charges stays only as "Name (baja)" so the
                // money records keep their meaning; everything else about them (photo, phones, notes) is erased.
                // In a group, someone who still owes keeps their WhatsApp so they can be reminded.
                const person = people.find((x) => x.id === personId);
                if (!person) return;
                const mine = charges.filter((c) => c.personId === personId);
                if (!mine.length) {
                  const d = await client.models.Person.delete({ id: personId });
                  if (d.errors?.length) throw new Error('seat');
                } else {
                  const label = `${person.name.trim().split(/\s+/)[0]} (baja)`;
                  const tel = keepsPhone(project?.plans ?? [], mine, personId) ? person.tel : 'baja';
                  for (let i = 0; i < mine.length; i += 10) {
                    const rs = await Promise.all(mine.slice(i, i + 10).map((c) => client.models.Charge.update({ id: c.id, personName: label, tel })));
                    if (rs.some((x) => x.errors?.length)) throw new Error('seat');
                  }
                  const u = await client.models.Person.update({
                    id: personId, name: label, tel, status: 'RELEASED', note: null, helpers: [], helperNames: [], helperRels: [], sendTo: null, emblem: null, photo: null,
                    photoConsent: false, consentShared: false, heldOn: null, regAt: null, via: null,
                    keyCode: null, keyOn: null, keyAt: null, // a keychain of someone dada de baja must never open anything again
                  });
                  if (u.errors?.length) throw new Error('seat');
                }
                await load();
                return;
              }
              const r = await client.models.Person.update({ id: personId, ...patch });
              if (r.errors?.length) throw new Error('seat');
              await load();
            }, () => land(action === 'release' ? (placesOn(project) ? { id: 'places' } : { id: 'people' }) : action === 'extend' ? { id: 'places' } : { id: 'seat', personId }, message));
          }}
          onKey={(personId, action) => {
            const person = people.find((x) => x.id === personId);
            if (!person) return;
            void run(async () => {
              if (action === 'emblem') {
                const taken = people.filter((x) => x.status !== 'RELEASED').map((x) => x.emblem ?? '');
                const pick = pickEmblems(taken, 1)[0];
                if (!pick) throw new Error('emblem');
                const r = await client.models.Person.update({ id: personId, emblem: pick.id });
                if (r.errors?.length) throw failed(r.errors);
              } else {
                const now = new Date().toISOString();
                // 'activate' reuses a code that already exists (never two codes for one person); 'new' always makes another.
                const patch =
                  action === 'activate' ? { keyCode: person.keyCode || newKeyCode(), keyOn: true, keyAt: person.keyCode ? person.keyAt : now }
                  : action === 'on' ? { keyOn: true }
                  : action === 'off' ? { keyOn: false }
                  : { keyCode: newKeyCode(), keyOn: true, keyAt: now };
                const r = await client.models.Person.update({ id: personId, ...patch });
                if (r.errors?.length) throw failed(r.errors);
              }
              await load();
            }, () => setNote(
              action === 'emblem' ? 'Listo. Ya tiene su dibujo.'
              : action === 'activate' ? 'Listo. Su llavero está activo.'
              : action === 'on' ? 'Listo. Su llavero volvió a funcionar.'
              : action === 'off' ? 'Listo. Su llavero ya no abre nada.'
              : 'Listo. Hay un código nuevo. El llavero anterior ya no sirve.',
            ));
          }}
          onCheck={(id) => {
            void run(async () => {
              const r = await client.mutations.peyAction({ action: 'checkCharge', id });
              if (r.errors?.length) throw failed(r.errors);
              await load();
              setNote(r.data === 'PAID' ? 'Sí, ya pagó.' : 'Todavía no vemos el pago. Intenta en un momento.');
            });
          }}
          onRefresh={(id) => {
            // The status before this check: `accounts` here is the render before `load()` ran.
            const wasActive = accounts.some((a) => a.id === id && a.codiStatus === 'ACTIVE');
            void run(async () => {
              const r = await client.mutations.peyAction({ action: 'refreshAccount', id });
              if (r.errors?.length) throw failed(r.errors);
              await load();
            }, async () => {
              // When the check finds the account active, say so: it is the moment the person can start charging.
              let nowActive = wasActive;
              if (!wasActive) {
                const cur = await client.models.Account.get({ id }).catch(() => null);
                nowActive = cur?.data?.codiStatus === 'ACTIVE';
              }
              setNote(nowActive && !wasActive ? 'Cuenta lista para cobrar. Ya puedes crear tu vaquita.' : 'Ya revisamos la cuenta.');
            }, 'account');
          }}
        />
      </LeaveGuard>
      </div>
    </Shell>
  );
}
