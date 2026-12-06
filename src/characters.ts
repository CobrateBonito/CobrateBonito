// Los personajes de Cóbrate bonito: ilustraciones 3D (src/characterArt.ts), en una caja de 240 x 232
// para que la app, las páginas públicas y el comprobante los usen igual.

import { ART } from './characterArt.ts';

export type CharacterName = 'angustias' | 'millonario' | 'puntual' | 'cobrador' | 'desaparecido' | 'endeudado' | 'vaquita';

export const CHARACTER_LABEL: Record<CharacterName, string> = {
  angustias: 'El Angustias, una cartera asustada',
  millonario: 'El Millonario, una moneda con lentes oscuros',
  puntual: 'El Puntual, un billete que señala su reloj',
  cobrador: 'El Cobrador, una calculadora con megáfono',
  desaparecido: 'El Desaparecido, una cartera vacía que se escapa',
  endeudado: 'El Endeudado, un ticket arrugado y sudando',
  vaquita: 'La Vaquita, una vaca con un sombrero lleno de billetes',
};

const BOX_W = 240;
const BOX_H = 232;

/** The picture without an <svg> wrapper, centered and fitted in the 240 x 232 box. */
export function characterShapes(name: CharacterName): string {
  const a = ART[name];
  const k = Math.min(BOX_W / a.w, BOX_H / a.h);
  const w = Math.round(a.w * k);
  const h = Math.round(a.h * k);
  return `<image href="${a.src}" x="${Math.round((BOX_W - w) / 2)}" y="${BOX_H - h}" width="${w}" height="${h}"/>`;
}

export function characterSvg(name: CharacterName, className = 'character'): string {
  return `<svg class="${className}" viewBox="0 0 ${BOX_W} ${BOX_H}" role="img" aria-label="${CHARACTER_LABEL[name]}" xmlns="http://www.w3.org/2000/svg">${characterShapes(name)}</svg>`;
}
