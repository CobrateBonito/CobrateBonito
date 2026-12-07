// Phone numbers stay hidden (only the last 4 digits) until the organizer asks to see them. They show for 30 seconds and hide again.
import { useSyncExternalStore } from 'react';

export const REVEAL_MS = 30_000;

let until = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function showNumbers(now = Date.now()) {
  until = now + REVEAL_MS;
  if (timer) clearTimeout(timer);
  timer = setTimeout(hideNumbers, REVEAL_MS);
  emit();
}

export function hideNumbers() {
  until = 0;
  if (timer) clearTimeout(timer);
  timer = undefined;
  emit();
}

export function numbersShown(now = Date.now()): boolean {
  return now < until;
}

export function useNumbersShown(): boolean {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => until > 0,
  );
}

/** `•••• 5821` for a phone number (or any digits): never more than the last 4. */
export function maskTel(t: string): string {
  const d = t.replace(/\D/g, '');
  return d.length >= 4 ? `•••• ${d.slice(-4)}` : '••••';
}
