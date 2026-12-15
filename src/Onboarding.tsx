import { useEffect, useState } from 'react';
import { Choice, Status, Volver } from './ui';

/**
 * Guía inicial (Punto 6a): lo que se puede hacer con la app y la elección de
 * experiencia (libre o guiada). También se vuelve a ver con el botón «?» (Punto 6b).
 */

export type Experiencia = 'libre' | 'guiada';

const VISTA_KEY = 'cb-vista';
const BIENVENIDA_KEY = 'cb-bienvenida';
const A11Y_KEY = 'cb-a11y';

/** La experiencia guardada: la simplificada es la guiada, la completa es la libre. */
function leerExperiencia(): Experiencia {
  try {
    return localStorage.getItem(VISTA_KEY) === 'simplificada' ? 'guiada' : 'libre';
  } catch {
    return 'libre';
  }
}

/**
 * Guarda la experiencia elegida: la vista (`cb-vista`) y la voz (`cb-a11y`).
 * a11y.ts es el dueño del módulo de accesibilidad: lee la clave `cb-a11y` y aplica
 * voz, sonido, contraste y letra. Esta guía solo escribe esa clave, no la lee ni
 * la interpreta; si ya había una preferencia guardada (por ejemplo, colores
 * fuertes), se conserva y solo cambia la voz.
 * En repaso no se escribe `cb-bienvenida` (ya existe): solo cambia la experiencia.
 */
function guardarEleccion(exp: Experiencia, repaso: boolean) {
  try {
    localStorage.setItem(VISTA_KEY, exp === 'guiada' ? 'simplificada' : 'completa');
    let prev: Record<string, unknown> = {};
    try {
      prev = JSON.parse(localStorage.getItem(A11Y_KEY) ?? '{}') as Record<string, unknown>;
    } catch {
      prev = {};
    }
    localStorage.setItem(A11Y_KEY, JSON.stringify({
      sound: true, hc: false, xl: false, ...prev, voice: exp === 'guiada',
    }));
    if (!repaso) localStorage.setItem(BIENVENIDA_KEY, '1');
  } catch {
    /* almacenamiento bloqueado (modo privado): la app sigue igual */
  }
}

export function Guia({ paso, repaso, onPaso, onEmpezar, onVolver, onInterceptBack }: {
  paso: number;
  /** Repaso desde el botón «?»: se puede cambiar la experiencia, pero no se vuelve a marcar la bienvenida. */
  repaso?: boolean;
  /** Cambiar de paso sin apilar el historial, para que «Volver» regrese a donde se estaba. */
  onPaso: (paso: number, repaso?: boolean) => void;
  /** Primer inicio: entrar a la app con la experiencia elegida. */
  onEmpezar: () => void;
  /** Repaso: volver a la pantalla de antes. */
  onVolver: () => void;
  /** El «Atrás» de la barra regresa un paso de la guía antes de salir de ella. */
  onInterceptBack: (fn: (() => boolean) | null) => void;
}) {
  const [exp, setExp] = useState<Experiencia | null>(() => (repaso ? leerExperiencia() : null));
  const p = Math.min(2, Math.max(0, paso));
  const ir = (n: number) => onPaso(n, repaso);
  useEffect(() => {
    onInterceptBack(() => {
      if (p === 0) return false;
      ir(p - 1);
      return true;
    });
    return () => onInterceptBack(null);
  });

  if (p === 0) {
    return (
      <section className="stack">
        <h1>Qué puedes hacer con esta app</h1>
        <ul>
          <li>Cobrar a quien te debe.</li>
          <li>Armar una lista de cobros entre amigos.</li>
          <li>Ver quién falta de pagar.</li>
          <li>Mandar comprobantes por WhatsApp.</li>
        </ul>
        <Choice primary label="Siguiente" onClick={() => ir(1)} />
        {repaso ? (
          <Volver onClick={onVolver} />
        ) : null}
      </section>
    );
  }

  if (p === 1) {
    return (
      <section className="stack">
        <h1>Elige tu experiencia</h1>
        <p className="lead">Hay dos formas de usar la app. Elige la que te guste más.</p>
        <Choice primary={exp === 'libre'} label="Libre" hint="Ves todo y vas a tu ritmo." onClick={() => setExp('libre')} />
        <Choice primary={exp === 'guiada'} label="Guiada" hint="Letra grande, un paso a la vez, y la app te explica cada pantalla con voz." onClick={() => setExp('guiada')} />
        {exp ? (
          <Status kind="paid">
            {exp === 'guiada' ? 'Elegiste la guiada.' : 'Elegiste la libre.'}
          </Status>
        ) : null}
        <Choice primary label="Siguiente" disabled={!exp} onClick={() => ir(2)} />
        <Volver label="Atrás" onClick={() => ir(0)} />
      </section>
    );
  }

  // Paso 2: confirmación.
  return (
    <section className="stack">
      <h1>Listo</h1>
      <p className="lead">{exp === 'guiada' ? 'Listo. Elegiste la experiencia guiada.' : 'Listo. Elegiste la experiencia libre.'}</p>
      <p className="lead">Si quieres cambiarla, toca el botón ? de arriba.</p>
      {repaso ? (
        <Choice primary label="Listo" onClick={() => { if (exp) guardarEleccion(exp, true); onVolver(); }} />
      ) : (
        <Choice primary label="Empezar" disabled={!exp} onClick={() => { if (exp) guardarEleccion(exp, false); onEmpezar(); }} />
      )}
      <Volver label="Atrás" onClick={() => ir(1)} />
    </section>
  );
}
