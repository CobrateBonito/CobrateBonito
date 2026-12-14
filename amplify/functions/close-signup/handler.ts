import type { Handler } from 'aws-lambda';
import { Amplify } from 'aws-amplify';
import { generateClient } from 'aws-amplify/data';
import { getAmplifyDataClientConfig } from '@aws-amplify/backend/function/runtime';
import { env } from '$amplify/env/close-signup';
import type { Schema } from '../../data/resource';
import { takesPlaceByStatus } from '../../../src/places';
import { listAll } from '../../../src/listAll';
import { closeSignup, type CloseStore } from '../../../src/closeSignup';
import { parseVaquita, signupState, todayMx } from '../../../src/vaquita';
import { parsePlans } from '../../../src/plans';
import { groupPlan, missingCharges } from '../../../src/group';

type Client = ReturnType<typeof generateClient<Schema>>;

/** A GraphQL call that fails returns errors instead of throwing; turn that into a real error. */
function must<T>(res: { data: T | null; errors?: readonly { message: string }[] }, what: string): T {
  if (res.errors?.length || res.data == null) throw new Error(`${what}: ${res.errors?.[0]?.message ?? 'sin datos'}`);
  return res.data;
}

function readers(client: Client): Pick<CloseStore, 'members' | 'charged'> {
  return {
    members: async (projectId) =>
      (await listAll<Schema['Person']['type']>((o) => client.models.Person.list(o)))
        .filter((p) => p.projectId === projectId && takesPlaceByStatus(p.status))
        .map((p) => ({ id: p.id, name: p.name, tel: p.tel })),
    charged: async (projectId) =>
      new Set((await listAll<Schema['Charge']['type']>((o) => client.models.Charge.list(o))).filter((c) => c.projectId === projectId).map((c) => c.personId)),
  };
}

/** Groups with a monthly fee: write this month's charges (and any missed one) for everyone who is in. */
async function chargeGroups(client: Client, projects: Schema['Project']['type'][], now: number) {
  const groups = projects.filter((p) => p.owner && !p.archived && groupPlan(parsePlans(p.plansJson)));
  if (!groups.length) return;
  const people = await listAll<Schema['Person']['type']>((o) => client.models.Person.list(o));
  const charges = await listAll<Schema['Charge']['type']>((o) => client.models.Charge.list(o));
  const today = todayMx(now);
  for (const project of groups) {
    try {
      const members = people.filter((p) => p.projectId === project.id).map((p) => ({ ...p, joinedAt: p.regAt ?? p.createdAt }));
      const rows = missingCharges(parsePlans(project.plansJson), members, charges.filter((c) => c.projectId === project.id), today);
      for (const r of rows) {
        // The id is fixed per person and month: if the app or the signup wrote it first, this one fails and that is fine.
        const res = await client.models.Charge.create({ ...r, status: 'PENDING', projectId: project.id, owner: project.owner as string });
        if (res.errors?.length) console.warn('group charge not written', r.id.slice(0, 10), res.errors[0].message.slice(0, 120));
      }
      if (rows.length) console.log('group charges', project.id.slice(0, 8), rows.length);
    } catch (e) {
      console.error('group charges failed', (e as Error).message.slice(0, 200));
    }
  }
}

export const handler: Handler = async () => {
  const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(env);
  Amplify.configure(resourceConfig, libraryOptions);
  const client = generateClient<Schema>({ authMode: 'iam' });
  const now = Date.now();

  const projects = await listAll<Schema['Project']['type']>((o) => client.models.Project.list(o));
  const due = projects.filter((p) => p.owner && signupState(parseVaquita(p.vaquitaJson), now) === 'due');
  for (const project of due) {
    try {
      const store: CloseStore = {
        ...readers(client),
        addCharge: async (r) => {
          must(await client.models.Charge.create({ ...r, status: 'PENDING', projectId: project.id, owner: project.owner as string }), 'guardar cobro');
        },
        save: async (id, vaquitaJson) => {
          must(await client.models.Project.update({ id, vaquitaJson, open: false }), 'cerrar inscripción');
        },
      };
      const result = await closeSignup(project, store, now);
      console.log('close-signup', project.id.slice(0, 8), result);
    } catch (e) {
      // One broken project must not stop the others; the next run tries again.
      console.error('close-signup failed', (e as Error).message.slice(0, 200));
    }
  }
  await chargeGroups(client, projects, now);
};
