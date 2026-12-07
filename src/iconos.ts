// The set of icons (public/iconos/*.webp) that replaces the emojis in buttons and project drawings.
// An emoji that has one is shown as its picture; any other emoji is shown as is.

const BY_EMOJI: Record<string, string> = {
  '💰': 'bolsa-dinero',
  '💬': 'megafono',
  '🔄': 'reloj',
  '👤': 'vaca-sonrisa',
  '🐮': 'peluche',
  '✅': 'lista-palomita',
  '🔗': 'equipo',
  '📝': 'lista-lapiz',
  '✍️': 'lista-lapiz',
  '🏦': 'tarjeta-mano',
  '🍕': 'pizza',
  '💵': 'cartera',
};

export const iconUrl = (name: string) => `/iconos/${name}.webp`;

/** The picture for an emoji, or undefined when it has none. */
export const emojiIconUrl = (glyph: string): string | undefined => (BY_EMOJI[glyph] ? iconUrl(BY_EMOJI[glyph]) : undefined);
