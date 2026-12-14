// Made-up data for the test account the judges use: one project of each kind, with people who have paid and
// people who have not. Pure (no React, no backend) so it can be tested. Ids are fixed per account, so loading
// again only writes what is missing (for example, after someone deletes a project).
import { missingCharges } from './group.ts';
import type { Plan } from './plans.ts';
import { buildOpenVaquita, buildVaquita, chargeRows, MAX_HEADS, type Vaquita } from './vaquita.ts';

/** 55 0000 XXXX is not an assigned line: nothing sent to these numbers reaches anybody. */
const tel = (n: number) => `550000${String(n).padStart(4, '0')}`;

const shift = (ym: string, delta: number) => {
  const n = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1 + delta;
  return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`;
};

export type SampleProject = {
  id: string; name: string; capacity: number; holdDays: number; open: boolean; accountId: string;
  vaquitaJson?: string; plansJson?: string;
};
export type SamplePerson = {
  id: string; projectId: string; name: string; tel: string; emblem?: string; status: 'ENROLLED' | 'RELEASED';
  via: 'MANUAL' | 'QR'; heldOn: string; regAt: string; startMonth?: string;
  helpers?: string[]; helperNames?: string[]; helperRels?: string[]; sendTo?: string; consentShared?: boolean;
};
export type SampleCharge = {
  id: string; projectId: string; personId: string; personName: string; tel: string; accountId: string;
  concept: string; amount: number; month: string; status: 'PENDING' | 'PAID'; via?: 'CODI'; paidAt?: string;
  dueOn?: string; period?: number; confirmsPlace?: boolean;
};

/** `today` is YYYY-MM-DD, `now` an ISO time, `seed` something that is the same every time for this account. */
export function sampleData(today: string, now: string, accountId: string, seed: string) {
  const projects: SampleProject[] = [];
  const people: SamplePerson[] = [];
  const charges: SampleCharge[] = [];
  const month = today.slice(0, 7);
  const id = (k: string) => `demo-${seed}-${k}`;
  const emblems = ['gato', 'perro', 'pez', 'abeja', 'uvas', 'sandia', 'limon', 'tortuga'];
  let next = 101;

  const member = (projectId: string, key: string, name: string, i: number, extra: Partial<SamplePerson> = {}): SamplePerson => {
    const p: SamplePerson = { id: id(key), projectId, name, tel: tel(next++), emblem: emblems[i % emblems.length], status: 'ENROLLED', via: 'MANUAL', heldOn: now, regAt: now, ...extra };
    people.push(p);
    return p;
  };
  const vaquita = (key: string, v: Vaquita, capacity = v.heads) => {
    projects.push({ id: id(key), name: v.name, capacity, holdDays: 5, open: true, accountId, vaquitaJson: JSON.stringify(v) });
    return id(key);
  };

  // A vaquita with the data typed in: `paid[i]` payments already made by person i.
  const fixed = (key: string, v: Vaquita, names: string[], paid: number[]) => {
    const projectId = vaquita(key, v);
    names.forEach((name, i) => {
      const p = member(projectId, `${key}-${i}`, name, i);
      chargeRows(v, today, i).forEach((r, n) => {
        const done = n < paid[i];
        charges.push({ id: id(`${key}-${i}-c${n}`), projectId, personId: p.id, personName: p.name, tel: p.tel, accountId, ...r, status: done ? 'PAID' : 'PENDING', ...(done ? { via: 'CODI' as const, paidAt: now } : {}) });
      });
    });
  };
  const must = (r: { ok: true; vaquita: Vaquita } | { ok: false; error: string }) => {
    if (!r.ok) throw new Error(r.error);
    return r.vaquita;
  };

  fixed('cena', must(buildVaquita({ name: 'Cena de fin de año (ejemplo)', heads: 6, mode: 'ONCE', total: 1800 }, today)),
    ['Rosa Martínez', 'Juan López', 'Elena Ruiz', 'Pedro Sánchez', 'Lucía Torres', 'Marta Díaz'], [1, 1, 1, 0, 0, 0]);

  // Two payments already due, two still to come.
  const tandaStart = `${shift(month, -1)}-05`;
  fixed('viaje', must(buildVaquita({ name: 'Viaje a la playa (ejemplo)', heads: 4, mode: 'TANDA', total: 4800, cadence: 'MONTHLY', periods: 4, start: tandaStart }, today, { allowPastStart: true })),
    ['Hugo Ramírez', 'Carmen Vega', 'Luis Pérez', 'Sofía Cruz'], [2, 2, 1, 0]);

  // Signup by link, still open for a month: one with a total to split, one with a fee per person.
  const until = new Date(Date.parse(now) + 30 * 86_400_000).toISOString();
  const open = (key: string, v: Vaquita, names: string[]) => {
    const projectId = vaquita(key, v, MAX_HEADS);
    names.forEach((name, i) => member(projectId, `${key}-${i}`, name, i, { via: 'QR' }));
  };
  open('regalo', must(buildOpenVaquita({ name: 'Regalo para la maestra (ejemplo)', total: 900, until, mode: 'ONCE' }, today)),
    ['Ana Gómez', 'Raúl Ortiz', 'Inés Mora']);
  open('posada', must(buildOpenVaquita({ name: 'Posada del barrio (ejemplo)', each: 150, until, mode: 'ONCE' }, today)),
    ['Diego Flores', 'Paula Reyes']);

  // A workshop with a monthly fee that started two months ago.
  const start = shift(month, -2);
  const plans: Plan[] = [
    { id: 'inscripcion', kind: 'ONCE', concept: 'Inscripción', amount: 40, accountId },
    { id: 'mensualidad', kind: 'MONTHLY', concept: 'Mensualidad', amount: 130, accountId, start, months: 8, dueDay: 5 },
  ];
  const taller = id('taller');
  projects.push({ id: taller, name: 'Taller de danza (ejemplo)', capacity: 0, holdDays: 5, open: true, accountId, plansJson: JSON.stringify(plans) });
  const students = [
    member(taller, 'taller-0', 'Alma Núñez', 0, { startMonth: start }),
    member(taller, 'taller-1', 'Bruno Salas', 1, { startMonth: start }),
    // Pays from a relative's phone, which has CoDi.
    member(taller, 'taller-2', 'Celia Ríos', 2, { startMonth: start, helpers: [tel(201)], helperNames: ['Toño Ríos'], helperRels: ['su hijo'], sendTo: tel(201), consentShared: true }),
    member(taller, 'taller-3', 'Dora Luna', 3, { startMonth: month }),
  ];
  // How many of their charges, oldest first, each one has paid: up to date, one behind, two behind, only the fee to enrol.
  const owes = [0, 1, 2, 1];
  const written = missingCharges(plans, students.map((p) => ({ ...p, joinedAt: p.regAt })), [], today);
  students.forEach((p, i) => {
    const mine = written.filter((c) => c.personId === p.id).sort((a, b) => a.month.localeCompare(b.month));
    mine.forEach((c, n) => {
      const done = n < mine.length - owes[i];
      charges.push({ ...c, projectId: taller, status: done ? 'PAID' : 'PENDING', ...(done ? { via: 'CODI' as const, paidAt: now } : {}) });
    });
  });
  // Someone who left still owing one month: the WhatsApp stays so they can be reminded.
  const out = member(taller, 'taller-baja', 'Ernesto (baja)', 4, { status: 'RELEASED', emblem: undefined, startMonth: start });
  charges.push({ id: id('baja-c'), projectId: taller, personId: out.id, personName: out.name, tel: out.tel, accountId, concept: 'Mensualidad', amount: 130, month: shift(month, -1), status: 'PENDING' });

  return { projects, people, charges };
}
