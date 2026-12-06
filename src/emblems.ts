// A bank of pictures so each person has an identifier the collector can tell apart at a glance, and that can be
// printed on a keychain. Rule: no two people who hold a place share one. Each has a word too, so nothing depends
// on seeing the picture well.
//
// The bank is made of our characters (public/sellos/<character>.webp) on a colored badge: 8 characters x 10 colors
// x 2 shapes = 160 different ones, more than a vaquita can hold. The first drawings of the app (emojis) stay
// recognized so people who already hold one keep it, but they are no longer offered.

export interface Emblem {
  id: string;
  /** A text stand-in (an emoji), for lists and file names. */
  glyph: string;
  name: string;
  /** Picture of the character, when the emblem is one of ours. */
  art?: string;
  /** Badge color behind it. */
  bg?: string;
  /** Badge shape: round or rounded square. */
  square?: boolean;
}

const CHARACTERS = [
  { id: 'cobrador', name: 'Cobrador', glyph: '🧮' },
  { id: 'angustias', name: 'Angustias', glyph: '👛' },
  { id: 'desaparecido', name: 'Desaparecido', glyph: '👝' },
  { id: 'endeudado', name: 'Endeudado', glyph: '🧾' },
  { id: 'millonario', name: 'Millonario', glyph: '🪙' },
  { id: 'puntual', name: 'Puntual', glyph: '💵' },
  { id: 'cobrate', name: 'Cóbrate', glyph: '😉' },
  { id: 'vaquita', name: 'Vaquita', glyph: '🐮' },
];

const COLORS = [
  { id: 'amarillo', name: 'amarillo', bg: '#F5F04E' },
  { id: 'rosa', name: 'rosa', bg: '#FF70B8' },
  { id: 'verde', name: 'verde', bg: '#B8F36B' },
  { id: 'azul', name: 'azul', bg: '#7C8CFF' },
  { id: 'naranja', name: 'naranja', bg: '#FFA94D' },
  { id: 'morado', name: 'morado', bg: '#C3A6FF' },
  { id: 'menta', name: 'menta', bg: '#7FE8D0' },
  { id: 'rojo', name: 'rojo', bg: '#FF7A70' },
  { id: 'celeste', name: 'celeste', bg: '#8FD3FF' },
  { id: 'durazno', name: 'durazno', bg: '#FFD0B0' },
];

/** Round ones first, then the squares, so a small group only sees round badges. */
export const EMBLEMS: Emblem[] = [false, true].flatMap((square) =>
  COLORS.flatMap((c) =>
    CHARACTERS.map((ch) => ({
      id: `${ch.id}-${c.id}${square ? '-sq' : ''}`,
      glyph: ch.glyph,
      name: `${ch.name} ${c.name}${square ? ' cuadrado' : ''}`,
      art: `/sellos/${ch.id}.webp`,
      bg: c.bg,
      square,
    })),
  ),
);

/** The first drawings of the app. */
const LEGACY: Emblem[] = [
  { id: 'gato', glyph: '🐱', name: 'Gato' },
  { id: 'perro', glyph: '🐶', name: 'Perro' },
  { id: 'pajaro', glyph: '🐦', name: 'Pájaro' },
  { id: 'tortuga', glyph: '🐢', name: 'Tortuga' },
  { id: 'pez', glyph: '🐟', name: 'Pez' },
  { id: 'mariposa', glyph: '🦋', name: 'Mariposa' },
  { id: 'abeja', glyph: '🐝', name: 'Abeja' },
  { id: 'elefante', glyph: '🐘', name: 'Elefante' },
  { id: 'manzana', glyph: '🍎', name: 'Manzana' },
  { id: 'limon', glyph: '🍋', name: 'Limón' },
  { id: 'sandia', glyph: '🍉', name: 'Sandía' },
  { id: 'uvas', glyph: '🍇', name: 'Uvas' },
  { id: 'platano', glyph: '🍌', name: 'Plátano' },
  { id: 'elote', glyph: '🌽', name: 'Elote' },
  { id: 'nopal', glyph: '🌵', name: 'Nopal' },
  { id: 'girasol', glyph: '🌻', name: 'Girasol' },
  { id: 'rosa', glyph: '🌹', name: 'Rosa' },
  { id: 'estrella', glyph: '⭐', name: 'Estrella' },
  { id: 'luna', glyph: '🌙', name: 'Luna' },
  { id: 'sol', glyph: '☀️', name: 'Sol' },
  { id: 'casa', glyph: '🏠', name: 'Casa' },
  { id: 'bicicleta', glyph: '🚲', name: 'Bicicleta' },
  { id: 'balon', glyph: '⚽', name: 'Balón' },
  { id: 'guitarra', glyph: '🎸', name: 'Guitarra' },
  { id: 'campana', glyph: '🔔', name: 'Campana' },
  { id: 'pan', glyph: '🍞', name: 'Pan' },
  { id: 'cafe', glyph: '☕', name: 'Café' },
  { id: 'paraguas', glyph: '☂️', name: 'Paraguas' },
];

export const emblemOf = (id?: string | null): Emblem | undefined => EMBLEMS.find((e) => e.id === id) ?? LEGACY.find((e) => e.id === id);
export const isEmblemId = (id: unknown): id is string => typeof id === 'string' && !!emblemOf(id);

export const freeEmblems = (taken: Iterable<string>): Emblem[] => {
  const used = new Set(taken);
  return EMBLEMS.filter((e) => !used.has(e.id));
};

/** `n` different free pictures, in random order. `rnd` is injectable for tests. */
export function pickEmblems(taken: Iterable<string>, n: number, rnd: () => number = Math.random): Emblem[] {
  const free = freeEmblems(taken);
  // Round badges first: a small group never needs the square ones.
  const round = free.filter((e) => !e.square);
  const pool = round.length >= n ? round : free;
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, n);
}
