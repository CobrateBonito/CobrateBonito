// A drawing per project, so the collector always sees where they are. Pure functions: tested without a screen.
// A different set from the people's pictures (emblems.ts), so a project is never mistaken for a person.

export interface ProjectIcon {
  id: string;
  /** An emoji, shown when there is no picture (and for projects saved with the first set). */
  glyph: string;
  name: string;
  /** File name in public/iconos, without extension. */
  img?: string;
}

/** What is offered today: the icon set. Ids that already existed keep their meaning (tanda, tienda, cocina, ejercicio). */
export const PROJECT_ICONS: ProjectIcon[] = [
  { id: 'viaje', glyph: '🧳', name: 'Viaje', img: 'maleta' },
  { id: 'cocina', glyph: '🍔', name: 'Comida', img: 'plato' },
  { id: 'pizza', glyph: '🍕', name: 'Pizza', img: 'pizza' },
  { id: 'cafe', glyph: '☕', name: 'Café', img: 'cafe' },
  { id: 'fiesta', glyph: '🎉', name: 'Fiesta', img: 'confeti' },
  { id: 'regalo', glyph: '🎁', name: 'Regalo', img: 'regalo' },
  { id: 'tanda', glyph: '🤝', name: 'Paguitos', img: 'apreton' },
  { id: 'ejercicio', glyph: '👟', name: 'Deporte', img: 'tenis-azul' },
  { id: 'picnic', glyph: '🧺', name: 'Picnic', img: 'canasta' },
  { id: 'bici', glyph: '🚲', name: 'Paseo en bici', img: 'bici' },
  { id: 'foto', glyph: '📷', name: 'Fotos', img: 'camara' },
  { id: 'tienda', glyph: '🛒', name: 'Compras', img: 'carrito' },
];

/** Saved by the first version: still shown as they were, no longer offered. */
const OLD_ICONS: ProjectIcon[] = [
  { id: 'costura', glyph: '🧵', name: 'Costura' },
  { id: 'pintura', glyph: '🎨', name: 'Pintura' },
  { id: 'tejido', glyph: '🧶', name: 'Tejido' },
  { id: 'baile', glyph: '💃', name: 'Baile' },
  { id: 'musica', glyph: '🎵', name: 'Música' },
];

type Row = { id: string; icon?: string | null; createdAt?: string | null };

/** The chosen drawing; while none was chosen, one by order of creation, so different projects look different. */
export function projectIcon(project: Row, all: Row[]): ProjectIcon {
  const chosen = PROJECT_ICONS.find((i) => i.id === project.icon) ?? OLD_ICONS.find((i) => i.id === project.icon);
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
