// Original rubber-hose characters, drawn as SVG strings so the app, the public pages and the
// receipt picture share them. No external files, so they also work inside an <img> of an SVG.

const INK = '#171717';
const WHITE = '#FFFDF5';

export type CharacterName = 'angustias' | 'millonario' | 'puntual';

export const CHARACTER_LABEL: Record<CharacterName, string> = {
  angustias: 'El Angustias, una cartera preocupada',
  millonario: 'El Millonario, una moneda con lentes oscuros',
  puntual: 'El Puntual, un billete con piernas',
};

const line = (d: string, w = 9) =>
  `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

/** A white glove: a puffy palm with a cuff. */
const glove = (x: number, y: number, turn = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${turn})" fill="${WHITE}" stroke="${INK}" stroke-width="4" stroke-linejoin="round">` +
  '<path d="M-13 4c-9-3-9-17 0-17 0-11 13-12 15-3 5-8 17-2 12 7 8 3 6 15-3 15-3 9-20 9-24-2z"/>' +
  '<path d="M-10 9h18l-2 9h-14z"/></g>';

/** A chunky shoe, toe pointing left (flip with mirror). */
const shoe = (x: number, y: number, fill: string, mirror = false) =>
  `<g transform="translate(${x} ${y}) scale(${mirror ? -1 : 1} 1)" stroke="${INK}" stroke-width="4" stroke-linejoin="round">` +
  `<path d="M8-10c6 4 9 14 6 20h-36c-8 0-8-14 2-15 9-1 14-3 16-9z" fill="${fill}"/>` +
  `<path d="M-23 10h38" fill="none" stroke-width="6" stroke-linecap="round"/></g>`;

/** Tall eyes with a pie-cut pupil. */
const eye = (x: number, y: number, rx = 15, ry = 21, dx = 0, dy = 4) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${WHITE}" stroke="${INK}" stroke-width="4"/>` +
  `<ellipse cx="${x + dx}" cy="${y + dy}" rx="${rx * 0.55}" ry="${ry * 0.55}" fill="${INK}"/>` +
  `<path d="M${x + dx} ${y + dy}l${rx * 0.6} ${-ry * 0.28}v${ry * 0.34}z" fill="${WHITE}"/>`;

const star = (x: number, y: number, r: number, fill = WHITE) =>
  `<path d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}z" fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`;

/** El Angustias: a worried wallet. */
function angustias(): string {
  return (
    line('M52 128C24 132 20 108 28 94') + line('M188 128c28 4 32-20 24-34') +
    line('M96 176c-2 14-12 22-10 36') + line('M144 176c2 14 12 22 10 36') +
    shoe(84, 218, '#5265FF') + shoe(156, 218, '#5265FF', true) +
    // A coin trying to escape, then the wallet body and its flap.
    `<circle cx="150" cy="52" r="22" fill="#F5F04E" stroke="${INK}" stroke-width="4"/>` + line('M150 42v20', 4) +
    `<rect x="46" y="54" width="148" height="126" rx="30" fill="#FF70B8" stroke="${INK}" stroke-width="5"/>` +
    `<path d="M46 86c0-22 12-32 30-32h88c18 0 30 10 30 32-40 14-108 14-148 0z" fill="#E7509C" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>` +
    `<circle cx="120" cy="88" r="9" fill="#F5F04E" stroke="${INK}" stroke-width="4"/>` +
    line('M78 100l24-9', 5) + line('M162 100l-24-9', 5) +
    eye(98, 124) + eye(142, 124) +
    `<path d="M96 163c8-12 40-12 48 0-8 4-16-5-24 1s-16-3-24-1z" fill="${INK}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>` +
    `<path d="M203 62c8 12 11 18 3 22s-14-5-3-22z" fill="#9BE4FF" stroke="${INK}" stroke-width="3"/>` +
    glove(29, 88, -15) + glove(211, 88, 15)
  );
}

/** El Millonario: a coin with dark glasses. */
function millonario(): string {
  return (
    line('M54 124C30 132 26 150 36 164') + line('M186 118c22 0 26-18 22-36') +
    line('M100 180c0 14-8 20-8 34') + line('M140 180c0 14 8 20 8 34') +
    shoe(90, 219, '#FF70B8') + shoe(150, 219, '#FF70B8', true) +
    `<circle cx="120" cy="108" r="78" fill="#F5F04E" stroke="${INK}" stroke-width="5"/>` +
    `<circle cx="120" cy="108" r="62" fill="none" stroke="${INK}" stroke-width="3" stroke-dasharray="3 10" stroke-linecap="round"/>` +
    `<path d="M66 84h48c2 34-42 38-48 0zM126 84h48c-6 38-50 34-48 0z" fill="${INK}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>` +
    line('M112 88h16M66 86l-18-8M174 86l18-8', 5) +
    `<path d="M76 92l10 0-8 12M136 92l10 0-8 12" fill="none" stroke="${WHITE}" stroke-width="4" stroke-linecap="round"/>` +
    `<path d="M88 134q32 40 64 0z" fill="${INK}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>` +
    `<path d="M108 148q12-9 24 0-4 10-12 10t-12-10z" fill="#FF70B8"/>` +
    glove(38, 169, 200) + glove(207, 76, 10) +
    star(34, 52, 17) + star(206, 150, 13) + star(184, 30, 10)
  );
}

/** El Puntual: a banknote in a hurry. */
function puntual(): string {
  return (
    line('M56 120C34 118 26 104 28 88') + line('M184 120c20 6 22 22 18 34') +
    line('M98 164c-6 18-24 18-30 40') + line('M142 164c6 16 8 28 22 42') +
    shoe(66, 210, '#5265FF') + shoe(168, 210, '#5265FF', true) +
    `<path d="M54 64q34-14 66 0t66 0v104q-34 14-66 0t-66 0z" fill="#B8F36B" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>` +
    `<path d="M66 76q28-9 54 2t54 0v80q-28 9-54-2t-54 0z" fill="none" stroke="${INK}" stroke-width="3"/>` +
    eye(100, 106, 14, 19) + eye(140, 106, 14, 19) +
    `<path d="M94 136q26 32 52 0z" fill="${INK}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>` +
    `<path d="M110 150q10-7 20 0-3 7-10 7t-10-7z" fill="#FF70B8"/>` +
    glove(29, 82, -10) + glove(202, 160, 160) +
    line('M16 130h22M10 150h28M20 170h18', 5)
  );
}

const DRAW: Record<CharacterName, () => string> = { angustias, millonario, puntual };

/** The drawing without an <svg> wrapper, in a 240 x 232 box. */
export const characterShapes = (name: CharacterName) => DRAW[name]();

export function characterSvg(name: CharacterName, className = 'character'): string {
  return `<svg class="${className}" viewBox="0 0 240 232" role="img" aria-label="${CHARACTER_LABEL[name]}" xmlns="http://www.w3.org/2000/svg">${DRAW[name]()}</svg>`;
}
