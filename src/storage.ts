/**
 * Where the wrong-attempt counter lives between launches.
 *
 * It must live OUTSIDE anything the secret unlocks: a wrong secret cannot open
 * an encrypted store, so a counter inside one could never be incremented by
 * the failures it exists to count.
 */
import type { LockoutState } from './lockout';

export interface LockoutStorage {
  /** The saved state, or null when there is none or it cannot be read. */
  read(): Promise<LockoutState | null>;
  write(state: LockoutState): Promise<void>;
  clear(): Promise<void>;
}

interface SecureStoreModule {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

// expo-secure-store's own rule; checked here so a bad key fails at mount, not
// on the first wrong attempt.
const SECURE_STORE_KEY = /^[A-Za-z0-9._-]+$/;

/** The key used when the app passes no `storage`. */
export const DEFAULT_LOCKOUT_STORAGE_KEY = 'lock-gate.lockout';

/**
 * expo-secure-store is an optional peer dependency. The require sits inside a
 * try so Metro treats it as optional: an app that passes its own storage
 * never needs the module installed.
 */
function loadSecureStore(): SecureStoreModule {
  try {
    return require('expo-secure-store') as SecureStoreModule;
  } catch {
    throw new Error(
      'lock-gate: expo-secure-store is not installed. Install it, or pass your own `storage` to LockProvider.',
    );
  }
}

function parse(raw: string | null): LockoutState | null {
  if (raw === null) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return null;
    const { failureCount, lockedUntil } = value as Record<string, unknown>;
    if (typeof failureCount !== 'number' || !Number.isInteger(failureCount)) return null;
    return {
      failureCount,
      lockedUntil: typeof lockedUntil === 'number' ? lockedUntil : null,
    };
  } catch {
    // A corrupt value must not lock anyone out permanently.
    return null;
  }
}

/** Keeps the counter in the platform keystore-backed store, as JSON. */
export function secureStoreLockoutStorage(key: string): LockoutStorage {
  if (!SECURE_STORE_KEY.test(key)) {
    throw new Error(`lock-gate: storage key must match ${SECURE_STORE_KEY}, got "${key}"`);
  }
  const store = loadSecureStore();

  return {
    read: async () => parse(await store.getItemAsync(key)),
    write: (state) => store.setItemAsync(key, JSON.stringify(state)),
    clear: () => store.deleteItemAsync(key),
  };
}

/**
 * Keeps the counter in memory only: killing the app resets it. For tests and
 * demos, never for a real lock.
 */
export function memoryLockoutStorage(): LockoutStorage {
  let saved: LockoutState | null = null;
  return {
    read: async () => saved,
    write: async (state) => {
      saved = state;
    },
    clear: async () => {
      saved = null;
    },
  };
}
