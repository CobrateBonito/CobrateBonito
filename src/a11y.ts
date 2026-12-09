// Preferencias de accesibilidad (voz, sonido, letra grande, colores fuertes), guardadas en
// localStorage (cb-a11y). Los tonos de sonido viven en src/feedback.ts.
import { useSyncExternalStore } from 'react';

export type A11y = { voice: boolean; sound: boolean; hc: boolean; xl: boolean };

const KEY = 'cb-a11y';
const DEFAULTS: A11y = { voice: false, sound: true, hc: false, xl: false };

function load(): A11y {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) || 'null') as Partial<A11y> | null;
    if (j && typeof j === 'object') return { ...DEFAULTS, ...j };
  } catch { /* storage can be blocked */ }
  const hc = typeof window !== 'undefined' && window.matchMedia?.('(prefers-contrast: more)').matches;
  return { ...DEFAULTS, hc: !!hc };
}

let state = load();
const listeners = new Set<() => void>();

export function getA11y(): A11y {
  return state;
}

function emit() {
  listeners.forEach((fn) => fn());
}

export function subscribeA11y(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useA11y(): A11y {
  return useSyncExternalStore(subscribeA11y, getA11y, getA11y);
}

export function applyA11y(s: A11y = state) {
  const root = document.documentElement;
  root.setAttribute('data-contrast', s.hc ? 'high' : 'normal');
  if (s.xl) root.setAttribute('data-text', 'xl');
  else root.removeAttribute('data-text');
}

export function updateA11y(patch: Partial<A11y>) {
  state = { ...state, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* optional */ }
  applyA11y();
  emit();
}

/**
 * Relee la preferencia guardada y la aplica. La guía inicial escribe `cb-a11y`
 * directamente en localStorage; sin esto, el estado en memoria quedaba viejo.
 */
export function reloadA11y() {
  state = load();
  applyA11y();
  emit();
}

export function speak(text: string) {
  try {
    if (!text || !('speechSynthesis' in window)) return;
    // iPhone only starts speech after a tap. Call this from that tap; later screens can continue.
    window.speechSynthesis.resume?.();
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'es-MX';
    u.rate = 0.9;
    const voices = window.speechSynthesis.getVoices() || [];
    const voice = voices.find((v) => v.lang.replace('_', '-').toLowerCase() === 'es-mx')
      || voices.find((v) => v.lang.toLowerCase().startsWith('es'));
    if (voice) u.voice = voice;
    window.speechSynthesis.speak(u);
  } catch { /* voice is optional */ }
}

export function stopSpeak() {
  try { window.speechSynthesis?.cancel(); } catch { /* optional */ }
}

/** iPhone only allows speech that starts in a tap. Call this from the tap; the next screen can continue. */
export function unlockSpeak() {
  try { window.speechSynthesis?.resume(); } catch { /* optional */ }
}

applyA11y();
try { window.speechSynthesis?.getVoices(); } catch { /* optional */ }
