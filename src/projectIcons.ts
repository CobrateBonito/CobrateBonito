// A drawing per project, so the collector always sees where they are. Pure functions: tested without a screen.
// A different set from the people's pictures (emblems.ts), so a project is never mistaken for a person.

export interface ProjectIcon {
  id: string;
  glyph: string;
  name: string;
}

export const PROJECT_ICONS: ProjectIcon[] = [
  { id: 'costura', glyph: '🧵', name: 'Costura' },
  { id: 'tienda', glyph: '🏪', name: 'Tienda' },
  { id: 'tanda', glyph: '🤝', name: 'Tanda' },
  { id: 'pintura', glyph: '🎨', name: 'Pintura' },
  { id: 'tejido', glyph: '🧶', name: 'Tejido' },
  { id: 'cocina', glyph: '🍲', name: 'Cocina' },
  { id: 'baile', glyph: '💃', name: 'Baile' },
  { id: 'ejercicio', glyph: '🤸', name: 'Ejercicio' },
  { id: 'musica', glyph: '🎵', name: 'Música' },
];

type Row = { id: string; icon?: string | null; createdAt?: string | null };

/** The chosen drawing; while none was chosen, one by order of creation, so different projects look different. */
export function projectIcon(project: Row, all: Row[]): ProjectIcon {
  const chosen = PROJECT_ICONS.find((i) => i.id === project.icon);
  if (chosen) return chosen;
  const order = [...all].sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? '') || a.id.localeCompare(b.id));
  const n = Math.max(0, order.findIndex((x) => x.id === project.id));
  return PROJECT_ICONS[n % PROJECT_ICONS.length];
}

/** Three drawings to offer, other than the current one; `page` moves to the next three ("Ver otros"). */
export function iconChoices(current: string, page: number): ProjectIcon[] {
  const others = PROJECT_ICONS.filter((i) => i.id !== current);
  return [0, 1, 2].map((k) => others[(page * 3 + k) % others.length]);
}
