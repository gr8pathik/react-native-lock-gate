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

interface FileSystemModule {
  Paths: { document: unknown };
  File: new (
    dir: unknown,
    name: string,
  ) => {
    readonly exists: boolean;
    text(): Promise<string>;
    // Sync in expo-file-system 19 (SDK 54), async from SDK 58.
    write(content: string): void | Promise<void>;
    delete(): void;
  };
}

// A plain name inside the documents folder: no separators, and no leading dot,
// which rules out "." and ".." as well as hidden files.
const FILE_NAME = /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/;

/** expo-file-system is an optional peer dependency, loaded like expo-secure-store. */
function loadFileSystem(): FileSystemModule {
  try {
    return require('expo-file-system') as FileSystemModule;
  } catch {
    throw new Error(
      'lock-gate: expo-file-system is not installed. Install it, or pass your own `storage` to LockProvider.',
    );
  }
}

/**
 * The default. Keeps the counter as JSON in a file in the app's documents
 * folder, so it has the same lifetime as the app's own data: deleted with the
 * app, and backed up or restored only under the app's own backup rules. The
 * Keychain, by contrast, survives deleting an app on iOS.
 */
export function fileLockoutStorage(name: string): LockoutStorage {
  if (!FILE_NAME.test(name)) {
    throw new Error(`lock-gate: storage file name must match ${FILE_NAME}, got "${name}"`);
  }
  const { File, Paths } = loadFileSystem();
  const file = () => new File(Paths.document, name);

  return {
    read: async () => {
      const f = file();
      return f.exists ? parse(await f.text()) : null;
    },
    write: async (state) => {
      await file().write(JSON.stringify(state));
    },
    clear: async () => {
      const f = file();
      if (f.exists) f.delete();
    },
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
