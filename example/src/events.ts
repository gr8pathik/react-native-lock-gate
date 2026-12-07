/**
 * The demo's event log. Kept outside React because the home screen is
 * unmounted while locked — exactly when onLock fires.
 */
import { useSyncExternalStore } from 'react';

export interface DemoEvent {
  id: number;
  at: number;
  kind: 'lock' | 'unlock' | 'library' | 'picker';
  text: string;
}

const MAX = 30;
let events: DemoEvent[] = [];
let nextId = 0;
const listeners = new Set<() => void>();

export function logEvent(kind: DemoEvent['kind'], text: string): void {
  const at = Date.now();
  events = [{ id: nextId++, at, kind, text }, ...events].slice(0, MAX);
  listeners.forEach((l) => l());
  // Mirrors the on-screen log to Metro so a test can be read without a screenshot.
  // Safe because event text never carries a secret or a file name.
  console.log(`[lock-gate-example] ${clock(at)} ${kind}: ${text}`);
}

export function clearEvents(): void {
  events = [];
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useEvents = () => useSyncExternalStore(subscribe, () => events);

export const clock = (at: number) => {
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};
