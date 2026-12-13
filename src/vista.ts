// La vista de la app: completa (todo a la vista) o simplificada (letra y botones
// grandes, un paso a la vez). Solo cambia la presentación; los datos y los cobros
// son los mismos en las dos. Se guarda en este navegador, con la clave `cb-vista`.
export type Vista = 'completa' | 'simplificada';

export const VISTA_KEY = 'cb-vista';

/** Un valor guardado solo vale si es una de las dos vistas; lo demás es completa. */
export function parseVista(value: unknown): Vista {
  return value === 'simplificada' ? 'simplificada' : 'completa';
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

// El almacenamiento del navegador, cuando existe y deja leerlo.
function defaultStore(): Store | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** La vista guardada en este navegador; completa cuando no hay nada o no se puede leer. */
export function loadVista(store: Store | null = defaultStore()): Vista {
  try {
    return parseVista(store?.getItem(VISTA_KEY));
  } catch {
    // Navegador en privado o almacenamiento bloqueado: la app sigue en completa.
    return 'completa';
  }
}

/** Guarda la vista en este navegador; si no se puede guardar, no rompe nada. */
export function saveVista(vista: Vista, store: Store | null = defaultStore()): void {
  try {
    store?.setItem(VISTA_KEY, vista);
  } catch {
    /* private mode */
  }
}

// Las pantallas que la vista guiada sí recorre. Las demás son de configuración.
const EN_GUIADA = new Set(['home', 'projects', 'who', 'person', 'charge', 'charge-more', 'cash', 'wait', 'qr', 'send-qr', 'paid', 'receipt', 'report']);

/** Si al activar la vista guiada se puede seguir en esta pantalla. */
export function sirveEnGuiada(viewId: string): boolean {
  return EN_GUIADA.has(viewId);
}

/** Escribe la vista en la raíz del documento, para que el CSS la lea. */
export function applyVista(vista: Vista): void {
  document.documentElement.setAttribute('data-vista', vista);
}
