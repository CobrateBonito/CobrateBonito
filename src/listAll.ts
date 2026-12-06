// A list call returns one page (100 rows by default), and the owner filter is applied AFTER reading that page:
// without following nextToken, rows silently disappear. This reads every page.

type Page<T> = { data: T[]; nextToken?: string | null; errors?: readonly { message: string }[] };

export async function listAll<T>(list: (options: { limit: number; nextToken?: string | null }) => Promise<Page<T>>): Promise<T[]> {
  const out: T[] = [];
  let nextToken: string | null | undefined;
  do {
    const page = await list({ limit: 500, nextToken });
    if (page.errors?.length) throw new Error(page.errors[0].message);
    out.push(...page.data);
    nextToken = page.nextToken;
  } while (nextToken);
  return out;
}
