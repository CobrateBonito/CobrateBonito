import { characterShapes } from './characters.ts';
import { money, type Helper } from './model.ts';

// Payment receipt and "code to pay" card: tall pictures (1080x1350) that are easy to read and easy to send.
// The receipt looks like a collectible card; the verifiable facts always stay on it. Pure functions only, so the screens can be restyled without touching this.

export interface ReceiptData {
  folio: string;
  projectName: string; // the vaquita the charge belongs to
  payerName: string;
  concept: string;
  amount: number;
  via: 'CASH' | 'CODI';
  recipient: string; // who receives the money
  paidAt: string; // ISO date
}

const INK = '#171717';
const SOFT = '#45434C';
const LIME = '#B8F36B';
const YELLOW = '#F5F04E';
const PINK = '#FF70B8';

export { money };

/** The account that receives, as the receipt shows it: all asterisks except the last 4 digits. The holder's name is not shown: it is not the payer's. */
export const maskClabe = (clabe: string) => {
  const d = clabe.replace(/\D/g, '');
  return d.length < 4 ? '' : 'CLABE ' + '*'.repeat(Math.max(d.length - 4, 0)) + d.slice(-4);
};

export const viaName = (v: ReceiptData['via']) => (v === 'CASH' ? 'Efectivo' : 'Por celular');

export const folioOf = (chargeId: string) => 'VQ-' + chargeId.replace(/-/g, '').slice(0, 6).toUpperCase();

export const dateLabel = (iso: string) =>
  new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' });

export const dateTimeLabel = (iso: string) =>
  `${dateLabel(iso)}, ${new Date(iso).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false })}`;

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/** Breaks a text into at most `lines` lines of about `n` characters, cutting on spaces. */
export function wrap(text: string, n: number, lines = 2): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let cur = '';
  for (const w of words) {
    if (cur && (cur + ' ' + w).length > n) {
      out.push(cur);
      cur = w;
    } else cur = cur ? cur + ' ' + w : w;
  }
  if (cur) out.push(cur);
  if (out.length > lines) {
    const rest = out.slice(lines - 1).join(' ');
    return [...out.slice(0, lines - 1), clip(rest, n)];
  }
  return out.map((l) => clip(l, n));
}

type TextOpts = { w?: number; fill?: string; anchor?: string };
const text = (x: number, y: number, size: number, txt: string, o: TextOpts = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}"${o.w ? ` font-weight="${o.w}"` : ''}${o.fill ? ` fill="${o.fill}"` : ''}${
    o.anchor ? ` text-anchor="${o.anchor}"` : ''
  }>${esc(txt)}</text>`;

const open = (fill = '#F7F5EF') =>
  `<svg viewBox="0 0 1080 1350" width="1080" height="1350" xmlns="http://www.w3.org/2000/svg" font-family="Inter, Segoe UI, Arial, sans-serif" fill="${INK}">` +
  `<rect width="1080" height="1350" fill="${fill}"/>`;

/** Heavy display lettering. An <img> of an SVG cannot load web fonts, so it falls back to a system black face. */
const title = (x: number, y: number, size: number, txt: string, o: TextOpts = {}) =>
  `<g font-family="Unbounded, Arial Black, Segoe UI, sans-serif">${text(x, y, size, txt, { w: 900, ...o })}</g>`;

export function receiptSvg(d: ReceiptData): string {
  let s = open(LIME);
  s += text(540, 80, 40, 'CÓBRATE BONITO', { w: 800, anchor: 'middle' });
  // A collectible card with its hard shadow.
  s += `<rect x="68" y="128" width="960" height="1160" rx="56" fill="${INK}"/><rect x="52" y="112" width="960" height="1160" rx="56" fill="#fff" stroke="${INK}" stroke-width="8"/>`;
  s += `<g transform="translate(360 130) scale(1.5)">${characterShapes('millonario')}</g>`;
  s += text(532, 556, 40, '¡MISIÓN CUMPLIDA!', { w: 800, anchor: 'middle' });
  s += title(532, 640, 76, 'YA PAGASTE', { anchor: 'middle' });
  const amount = money(d.amount);
  const size = amount.length > 9 ? 96 : 128;
  const width = Math.min(880, amount.length * size * 0.74 + 60);
  s += `<rect x="${532 - width / 2}" y="670" width="${width}" height="${size + 36}" rx="32" fill="${YELLOW}" stroke="${INK}" stroke-width="7"/>`;
  s += title(532, 670 + size + 4, size, amount, { anchor: 'middle' });
  // The verifiable facts, one per row.
  const rows: [string, string][] = [
    ['Estado', 'PAGADO ✓'],
    ['Vaquita', d.projectName],
    ['Concepto', d.concept],
    ['Pagó', d.payerName],
    ['Recibe', d.via === 'CASH' ? 'En mano · ' + d.recipient : d.recipient],
    ['Forma', viaName(d.via)],
    ['Fecha', dateTimeLabel(d.paidAt)],
    ['Folio', d.folio],
  ];
  rows.forEach(([label, value], i) => {
    const y = 872 + i * 46;
    s += text(104, y, 32, label, { fill: SOFT });
    s += text(960, y, 34, clip(value, 36), { w: 800, anchor: 'end' });
  });
  s += `<path d="M104 1214h856" stroke="${INK}" stroke-width="4" stroke-dasharray="2 14" stroke-linecap="round"/>`;
  s += text(532, 1250, 28, 'Comprobante de pago · no es factura', { fill: SOFT, anchor: 'middle' });
  s += text(540, 1330, 32, 'Tu cartera puede respirar tranquila.', { w: 700, anchor: 'middle' });
  return s + '</svg>';
}

export interface PayCardData {
  projectName: string;
  payerName: string;
  concept: string;
  amount: number;
  qrPng: string; // base64 PNG from Pey
}

/** The CoDi code as a picture, ready to send to whoever helps pay. */
export function payCardSvg(d: PayCardData): string {
  let s = open();
  s += `<rect width="1080" height="210" fill="${INK}"/><rect y="210" width="1080" height="14" fill="${PINK}"/>`;
  s += text(540, 108, 64, clip(d.projectName, 28), { w: 900, fill: '#fff', anchor: 'middle' });
  s += text(540, 178, 40, 'CÓDIGO PARA PAGAR', { w: 800, fill: YELLOW, anchor: 'middle' });
  s += text(540, 300, 40, 'PARA PAGAR POR', { w: 700, fill: SOFT, anchor: 'middle' });
  s += text(540, 372, 64, clip(d.payerName, 24), { w: 800, anchor: 'middle' });
  const paySize = d.amount >= 10000 ? 150 : 180;
  const payLabel = money(d.amount);
  s += `<rect x="${540 - Math.min(460, payLabel.length * paySize * 0.32)}" y="${540 - paySize + 20}" width="${Math.min(920, payLabel.length * paySize * 0.64)}" height="${paySize + 16}" rx="28" fill="${YELLOW}" stroke="#000" stroke-width="8"/>`;
  s += text(540, 540, paySize, payLabel, { w: 900, fill: INK, anchor: 'middle' });
  // Below the amount box (it ends at 576) and above the QR frame, with room for letters that hang.
  s += text(540, 620, 40, clip(d.concept, 34), { fill: SOFT, anchor: 'middle' });
  s += `<rect x="270" y="644" width="540" height="540" rx="28" fill="#fff" stroke="${INK}" stroke-width="10"/>`;
  s += `<image x="290" y="664" width="500" height="500" style="image-rendering:pixelated" href="data:image/png;base64,${d.qrPng}"/>`;
  const steps = ['Abre la app de tu banco', 'Elige CoDi y escanea el código', 'Confirma el pago'];
  steps.forEach((t, i) => {
    const yy = 1236 + i * 46;
    s += `<circle cx="150" cy="${yy - 14}" r="22" fill="${INK}"/>` + text(150, yy - 2, 30, String(i + 1), { w: 800, fill: '#fff', anchor: 'middle' });
    s += text(194, yy, 40, t, { w: 700 });
  });
  return s + '</svg>';
}

export const svgDataUrl = (svg: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

export function receiptText(d: ReceiptData) {
  return `Hola. Comprobante de pago de ${d.projectName}: ${d.payerName} pagó ${money(d.amount)} por ${d.concept}, ${viaName(d.via).toLowerCase()}, el ${dateLabel(d.paidAt)}. Folio ${d.folio}. Gracias por ayudar a pagar. Si tienes dudas, comunícate con ${d.payerName}.`;
}

/** Message sent with the code to whoever helps pay: says who they are helping, what for, and to ask first if in doubt. */
export function payText(d: PayCardData, helperName = '') {
  // Sent to the payer's own phone: they pay for themselves, nobody is being "helped".
  if (!helperName) {
    return (
      `Hola, ${d.payerName}. Te toca pagar ${money(d.amount)} de ${d.concept} en ${d.projectName}.\n\n` +
      'Para pagar: abre la app de tu banco, elige CoDi y escanea el código de la imagen. Si abriste este mensaje en el mismo celular con el que pagas, en la liga hay otras opciones.\n\n' +
      'Si tienes dudas, escríbele a quien organiza.'
    );
  }
  const hi = `Hola ${helperName}.`;
  return (
    `${hi} Estás ayudando a ${d.payerName} a pagar ${money(d.amount)} de ${d.concept} en ${d.projectName}.\n\n` +
    'Para pagar: abre la app de tu banco, elige CoDi y escanea el código de la imagen. Si abriste este mensaje en el mismo celular con el que pagas, en la liga hay otras opciones.\n\n' +
    `Si tienes dudas, comunícate con ${d.payerName} antes de aprobar o hacer el pago.`
  );
}

// Option A: WhatsApp opens with the message ready; the person still taps Send. We cannot know it arrived.
export const whatsappUrl = (tel10: string, msg: string) => `https://wa.me/52${tel10}?text=${encodeURIComponent(msg)}`;

export interface Dest {
  tel: string;
  label: string; // who it is: "María (hija)", or "Su celular"
  sub: string; // the number, partly hidden
  name: string; // first name to greet, empty when unknown
  chosen: boolean; // the person asked that codes and receipts go here
}

const maskTel = (t: string) => `•••• ${t.slice(-4)}`;

/** Who can receive a picture: the one the person chose first, then the other helpers, then the person. */
export function destinations(personTel: string, helpers: Helper[] = [], sendTo?: string | null, max = 3): Dest[] {
  const seen = new Set<string>();
  const out: Dest[] = [];
  for (const h of helpers) {
    if (!/^[0-9]{10}$/.test(h.tel) || seen.has(h.tel)) continue;
    seen.add(h.tel);
    const who = h.name ? (h.rel ? `${h.name} (${h.rel})` : h.name) : 'Su otro número con CoDi';
    out.push({ tel: h.tel, label: who, sub: maskTel(h.tel), name: h.name.trim().split(/\s+/)[0] ?? '', chosen: h.tel === sendTo });
  }
  if (!seen.has(personTel)) out.push({ tel: personTel, label: 'Su celular', sub: maskTel(personTel), name: '', chosen: personTel === sendTo });
  out.sort((x, y) => Number(y.chosen) - Number(x.chosen));
  return out.slice(0, max);
}

export function svgToPng(svg: string, width = 1080, height = 1350): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      c.getContext('2d')!.drawImage(img, 0, 0, width, height);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('png'))), 'image/png');
    };
    img.onerror = () => reject(new Error('image'));
    img.src = svgDataUrl(svg);
  });
}

/** A small PNG (720x900) as a data URL, light enough to store behind a link. */
export async function svgToSmallDataUrl(svg: string): Promise<string> {
  const blob = await svgToPng(svg, 720, 900);
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('read'));
    r.readAsDataURL(blob);
  });
}

/** Share sheet with the picture (iPhone: needs a tap, https and a recent iOS). Returns false when unavailable. */
export async function shareSvg(svg: string, filename: string, msg: string): Promise<boolean> {
  const file = new File([await svgToPng(svg)], filename, { type: 'image/png' });
  if (!navigator.canShare || !navigator.canShare({ files: [file] })) return false;
  try {
    await navigator.share({ files: [file], text: msg });
  } catch {
    /* cancelled by the person */
  }
  return true;
}

export async function saveSvg(svg: string, filename: string): Promise<void> {
  const url = URL.createObjectURL(await svgToPng(svg));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** The message that goes with the payer's own page, where they can ask their bank for the payment or see the code. */
export function payPageText(d: PayCardData, helperName = '') {
  const what = `${money(d.amount)} de ${d.concept} en ${d.projectName}`;
  return helperName
    ? `Hola, ${helperName}. A ${d.payerName} le toca pagar ${what}.\n\nEn este enlace está el código para pagarlo.`
    : `Hola, ${d.payerName}. Te toca pagar ${what}.\n\nEn este enlace puedes pedir la solicitud a tu banco o usar tu código para pagar.`;
}
