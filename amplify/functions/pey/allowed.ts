// The only bank accounts this app may use. The list lives in the ALLOWED_CLABES secret (never in the repo): whoever
// runs the app authorizes a CLABE there, so nobody who signs in can point the Pey key at an account of their own.
// An empty or missing list authorizes nothing.

export function allowedClabes(list: string | undefined): Set<string> {
  return new Set((list ?? '').split(/[,;\n]/).map((x) => x.replace(/\s/g, '')).filter((x) => /^[0-9]{18}$/.test(x)));
}

export function isAllowed(clabe: unknown, list: string | undefined): boolean {
  return typeof clabe === 'string' && allowedClabes(list).has(clabe);
}

/** Pey ids go inside a request path and the app's records can be edited by their owner: letters and digits only. */
export const isPeyId = (id: unknown): id is string => typeof id === 'string' && /^[0-9A-Za-z_-]+$/.test(id);
