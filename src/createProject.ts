// Creating a vaquita, safely: one tap (or one retry, or one unclear failure) must never make two vaquitas.
//
// The project's id is chosen here, on this phone, before the first attempt (see newCreateKey).
// A second attempt with the same id first checks whether the vaquita already exists; only when it
// certainly does not is it created. That is what makes a retry after a timeout or an unclear
// failure safe: the outcome is "created" (it landed), "failed" (it certainly did not) or
// "pending" (the check itself could not answer, so the person is asked to check before trying again).
// A double tap in the same tick never reaches this far: App's run() refuses a second call while one
// is in flight (busyRef), and the "Crear vaquita" button is disabled while busy.

export type CreateOutcome = 'created' | 'pending' | 'failed';

/** What a lookup by id says: the vaquita exists, it certainly does not, or the lookup itself failed. */
export type CreateCheck = 'found' | 'not-found' | 'unknown';

export type ProjectCreateInput = {
  id: string;
  name: string;
  capacity: number;
  holdDays: number;
  open: boolean;
  token: string;
  /** A vaquita has this; a group with a monthly fee has `plansJson` instead. */
  vaquitaJson?: string;
  plansJson?: string;
  accountId: string;
};

export type CreateStore = {
  /** Saves the project. Resolves { ok: true } only when it was saved. */
  create: (input: ProjectCreateInput) => Promise<{ ok: boolean }>;
  /** Looks the project up by the id this phone chose. */
  get: (id: string) => Promise<CreateCheck>;
};

/** The id of one creation attempt: random, so two vaquitas never share it by accident. */
export function newCreateKey(): string {
  return crypto.randomUUID();
}

/** The lookup, with a failed lookup reported as 'unknown' instead of throwing. */
export async function checkProjectCreated(store: Pick<CreateStore, 'get'>, id: string): Promise<CreateCheck> {
  try {
    return await store.get(id);
  } catch {
    return 'unknown';
  }
}

/**
 * Decides what happened to a creation attempt once the create call did not confirm it:
 * found means it landed after all, not-found means it did not, and an unanswered check
 * leaves it pending instead of claiming either.
 */
export function decideCreateOutcome(createOk: boolean, check: CreateCheck): CreateOutcome {
  if (createOk || check === 'found') return 'created';
  if (check === 'not-found') return 'failed';
  return 'pending';
}

/** Creates the vaquita once, with the key above: a retry with the same key never makes a second one. */
export async function createProjectOnce(store: CreateStore, input: ProjectCreateInput): Promise<CreateOutcome> {
  // A retry (or a second tap) with the same key: the vaquita may already exist.
  if ((await checkProjectCreated(store, input.id)) === 'found') return 'created';
  let created = false;
  try {
    created = (await store.create(input)).ok;
  } catch {
    created = false;
  }
  if (created) return 'created';
  // The create did not confirm: check whether it landed before saying it failed.
  return decideCreateOutcome(false, await checkProjectCreated(store, input.id));
}
