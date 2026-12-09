// Voz guía. Un texto por pantalla, en español de México, de tú a tú.
// Para cambiar lo que se escucha, edita solo este archivo.
// En la pantalla, el atributo data-guion indica cuál texto usar. Si hay uno dentro de otro, gana el de adentro.

type Trozo = { querySelector(sel: string): { textContent: string | null } | null };

function limpio(t: string | null | undefined): string {
  return (t || '').replace(/\s+/g, ' ').trim();
}

function leer(el: Trozo, sel: string): string {
  return limpio(el.querySelector(sel)?.textContent);
}

function nombre(el: Trozo): string {
  return leer(el, '.who-line span:not(.avatar)') || 'esta persona';
}

function monto(el: Trozo): string {
  return leer(el, '.amount');
}

type Guion = string | ((el: Trozo) => string);

export const GUION: Record<string, Guion> = {
  bienvenida: (el) => (el.querySelector('[data-falta-alta]')
    ? 'Bienvenida. Para armar tu primera lista de cobros, toca el interruptor de abajo y apaga la vista guiada.'
    : 'Bienvenida. Para empezar, toca Crear nuevo proyecto.'),
  proyectos: 'Estos son tus proyectos. Toca el nombre del que quieres abrir.',

  inicio: (el) => el.querySelector('[data-falta-alta]')
    ? 'Todavía falta armar tu lista de cobros. Eso se hace en la vista completa: toca el interruptor de arriba y apaga la vista guiada.'
    : el.querySelector('.choice.attention')
    ? 'Hay un cobro que se pagó dos veces. Toca Revisar pago doble para verlo.'
    : 'Este es tu proyecto. Aquí ves cuánto llevas cobrado este mes. Para cobrar, toca el botón que dice Cobrar.',

  quien: 'Elige a quién le vas a cobrar. Toca un nombre. Arriba están quienes todavía deben.',
  // BORRADOR: clave nueva de Cóbrate Bonito; texto pendiente de aprobación de Miss.
  cobros: (el) => `Estos son los cobros de ${nombre(el)}. Toca el que quieres cobrar.`,
  cobrar: (el) => `${nombre(el)} va a pagar${monto(el) ? ` ${monto(el)}` : ''}. Para el código, toca ${el.querySelector('[data-guiada]') ? 'Mostrar código QR' : 'Código QR'}. Si ya te dio el dinero, toca ${el.querySelector('[data-guiada]') ? 'Ya me pagó en efectivo' : 'Efectivo'}.`,
  // BORRADOR: clave nueva de Cóbrate Bonito; texto pendiente de aprobación de Miss.
  'cobrar-efectivo': (el) => `¿Ya te dio ${nombre(el)} el dinero en la mano? Si sí, toca Sí, ya lo recibí. Si no, toca No, regresar.`,
  esperando: (el) => `Estamos esperando a que ${nombre(el)} pague. Cuando pague, aquí se marca solo. Si quieres saber ya, toca Revisar si ya pagó.`,
  pagado: (el) => `${nombre(el)} ya pagó. Si quieres avisarle, toca Enviar comprobante. Para cobrar a otra persona, toca Siguiente persona.`,
  codigo: (el) => `Enséñale este código a ${nombre(el)} para que lo escanee con su banco. Cuando pague, se marca solo. También puedes tocar Mandar por WhatsApp.`,
  mandar: 'Toca el botón con el nombre para mandar el código por WhatsApp. Si no sirve, toca Otra forma.',
  comprobante: 'Toca el botón con el nombre para mandar el comprobante por WhatsApp. Si no sirve, toca Otra forma.',

  personas: 'Esta es tu lista de personas. Toca un nombre para ver sus datos, o toca Agregar persona.',
  persona: (el) => `Estos son los datos de ${nombre(el)}. Para cobrarle, toca Cobrarle. Para corregir algo, elige la otra opción.`,

  cuentas: 'Estas son las cuentas donde llega el dinero. Toca una para verla, o toca Agregar cuenta.',

  mas: 'Aquí hay más cosas de tu proyecto. Para ver quién pagó, toca Reporte del mes.',
  reporte: 'Este es el reporte del mes: cuánto esperabas, cuánto llegó y cuánto falta.',
  'ver-mejor': 'Aquí prendes o apagas la voz, la letra grande, los colores fuertes y el sonido. Toca el renglón que quieras cambiar.',

  'peligro-1': 'Cuidado. Esto borra todas las vaquitas, todas las personas y todos los cobros, y no se puede deshacer. Toca Entiendo solo si estás segura.',
  'peligro-2': 'Para seguir, escribe la palabra BORRAR tal como se ve. Luego toca Mandar código.',
  'peligro-3': 'Te llegó un código al correo. Escríbelo y toca Borrar solo si de verdad quieres borrar. Si no, toca No borrar nada.',

  // BORRADOR: texto pendiente de aprobación de Miss
  vaquita: 'Esta es tu vaquita: quién se apuntó y quién ya pagó. Para invitar a más gente, toca Mandar el enlace por WhatsApp.',
  // BORRADOR: texto pendiente de aprobación de Miss
  grupo: 'Este código abre la lista de la vaquita. No es un código de pago. Para mandarlo al grupo, toca Pegar en el grupo.',
  // BORRADOR: texto pendiente de aprobación de Miss
  'crear-proyecto': 'Arma tu vaquita: escribe el nombre, el total a repartir y cuántas personas son. Después toca Crear vaquita.',
};

const RESPALDO = 'Mira esta pantalla. Toca el botón grande de abajo, o toca Escuchar para que te la lea otra vez.';

function frase(id: string, el: Trozo): string {
  const g = GUION[id];
  if (!g) return '';
  const text = typeof g === 'function' ? g(el) : g;
  return limpio(text);
}

/** The guide for what is on screen. A later data-guion wins, so a step that just opened speaks instead of the page behind it. Lists are not the page guide. */
export function guionActual(): string {
  const main = document.querySelector('main');
  if (!main) return '';
  const marks = [...main.querySelectorAll('[data-guion]')].filter((el) => !el.matches('select, option, input, textarea'));
  for (let i = marks.length - 1; i >= 0; i--) {
    const el = marks[i];
    if ((el as HTMLElement).hidden || el.closest('[hidden]')) continue;
    const text = frase(el.getAttribute('data-guion') || '', el);
    if (text) return text;
  }
  return RESPALDO;
}

/** What to say when a list is opened. Short, and only after the person taps it. */
export function guionLista(el: Element): string {
  const id = el.getAttribute('data-guion') || '';
  const propio = frase(id, el);
  if (propio) return propio;
  const campo = el.closest('label');
  const name = limpio(campo?.querySelector(':scope > span')?.textContent);
  return name ? `Se abrió la lista ${name}. Elige una.` : 'Se abrió una lista. Elige una.';
}
