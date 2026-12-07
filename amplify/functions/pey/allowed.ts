// Which bank accounts this app may use. The ALLOWED_CLABES secret (never in the repo) decides:
//  - a list of CLABEs, separated by commas: only those accounts (nobody can point the Pey key at an account of their own);
//  - "*": open registration, any valid CLABE (18 digits with a correct check digit) can be registered by its owner;
//  - empty or missing: nothing is authorized.
import { isValidClabe } from '../../../src/clabe.ts';

export const isOpen = (list: string | undefined) => (list ?? '').trim() === '*';

export function allowedClabes(list: string | undefined): Set<string> {
  return new Set((list ?? '').split(/[,;\n]/).map((x) => x.replace(/\s/g, '')).filter((x) => /^[0-9]{18}$/.test(x)));
}

export function isAllowed(clabe: unknown, list: string | undefined): boolean {
  if (isOpen(list)) return isValidClabe(clabe);
  return typeof clabe === 'string' && allowedClabes(list).has(clabe);
}

/** Pey ids go inside a request path and the app's records can be edited by their owner: letters and digits only. */
export const isPeyId = (id: unknown): id is string => typeof id === 'string' && /^[0-9A-Za-z_-]+$/.test(id);
