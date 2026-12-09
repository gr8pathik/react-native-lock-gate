/**
 * The secure-store adapter. expo-secure-store is replaced by an in-memory map
 * so the tests run in node; what is under test is the parsing and the key
 * rules, which are this package's, not the platform's.
 */
const store = new Map<string, string>();
jest.mock(
  'expo-secure-store',
  () => ({
    getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void store.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void store.delete(k)),
  }),
  { virtual: true },
);

/**
 * expo-file-system's File, reduced to what the adapter uses. `write` is
 * swapped between sync (SDK 54) and async (SDK 58) to cover both.
 */
const files = new Map<string, string>();
let asyncWrite = true;
jest.mock(
  'expo-file-system',
  () => ({
    Paths: { document: { uri: 'file:///documents/' } },
    File: class {
      private name: string;
      constructor(_dir: unknown, name: string) {
        this.name = name;
      }
      get exists() {
        return files.has(this.name);
      }
      async text() {
        if (!files.has(this.name)) throw new Error('missing file');
        return files.get(this.name)!;
      }
      write(content: string) {
        if (!asyncWrite) return void files.set(this.name, content);
        return new Promise<void>((resolve) =>
          setTimeout(() => resolve(void files.set(this.name, content)), 0),
        );
      }
      delete() {
        if (!files.delete(this.name)) throw new Error('missing file');
      }
    },
  }),
  { virtual: true },
);

import { secureStoreLockoutStorage, memoryLockoutStorage, fileLockoutStorage } from './storage';

beforeEach(() => {
  store.clear();
  files.clear();
  asyncWrite = true;
});

describe('fileLockoutStorage', () => {
  it('round-trips a state in a file of the given name', async () => {
    const s = fileLockoutStorage('app.lockout');
    await s.write({ failureCount: 5, lockedUntil: 123 });
    expect(JSON.parse(files.get('app.lockout')!)).toEqual({ failureCount: 5, lockedUntil: 123 });
    expect(await s.read()).toEqual({ failureCount: 5, lockedUntil: 123 });
  });

  it('finishes writing before resolving, when write is async (SDK 58)', async () => {
    await fileLockoutStorage('app.lockout').write({ failureCount: 1, lockedUntil: null });
    expect(files.has('app.lockout')).toBe(true);
  });

  it('also works when write is sync (SDK 54)', async () => {
    asyncWrite = false;
    const s = fileLockoutStorage('app.lockout');
    await s.write({ failureCount: 2, lockedUntil: null });
    expect(await s.read()).toEqual({ failureCount: 2, lockedUntil: null });
  });

  it('reads a missing file as null', async () => {
    expect(await fileLockoutStorage('app.lockout').read()).toBeNull();
  });

  it.each([['not json'], ['"a string"'], ['null'], ['{"failureCount":"3"}']])(
    'treats a corrupt file %s as no state rather than a permanent lock',
    async (raw) => {
      files.set('app.lockout', raw);
      expect(await fileLockoutStorage('app.lockout').read()).toBeNull();
    },
  );

  it('clear removes only its own file, and is fine when there is none', async () => {
    files.set('other', 'x');
    const s = fileLockoutStorage('app.lockout');
    await s.clear();
    await s.write({ failureCount: 1, lockedUntil: null });
    await s.clear();
    expect(files.has('app.lockout')).toBe(false);
    expect(files.get('other')).toBe('x');
  });

  it.each([[''], ['has space'], ['slash/name'], ['..'], ['.hidden']])(
    'rejects name %p, which could leave the documents folder or hide the file',
    (name) => {
      expect(() => fileLockoutStorage(name)).toThrow(/name/i);
    },
  );
});

describe('secureStoreLockoutStorage', () => {
  it('round-trips a state under the given key', async () => {
    const s = secureStoreLockoutStorage('app_lockout');
    await s.write({ failureCount: 5, lockedUntil: 123 });
    expect(JSON.parse(store.get('app_lockout')!)).toEqual({ failureCount: 5, lockedUntil: 123 });
    expect(await s.read()).toEqual({ failureCount: 5, lockedUntil: 123 });
  });

  it('reads the format earlier versions wrote, so existing counts carry over', async () => {
    store.set('app_lockout', '{"failureCount":2,"lockedUntil":null}');
    expect(await secureStoreLockoutStorage('app_lockout').read()).toEqual({
      failureCount: 2,
      lockedUntil: null,
    });
  });

  it('reads nothing as null', async () => {
    expect(await secureStoreLockoutStorage('app_lockout').read()).toBeNull();
  });

  it.each([['not json'], ['"a string"'], ['null'], ['{"failureCount":"3"}']])(
    'treats a corrupt value %s as no state rather than a permanent lock',
    async (raw) => {
      store.set('app_lockout', raw);
      expect(await secureStoreLockoutStorage('app_lockout').read()).toBeNull();
    },
  );

  it('clear removes only its own key', async () => {
    store.set('other', 'x');
    const s = secureStoreLockoutStorage('app_lockout');
    await s.write({ failureCount: 1, lockedUntil: null });
    await s.clear();
    expect(store.has('app_lockout')).toBe(false);
    expect(store.get('other')).toBe('x');
  });

  it.each([[''], ['has space'], ['slash/key'], ['emoji🔒']])(
    'rejects key %p, which secure-store would refuse later',
    (key) => {
      expect(() => secureStoreLockoutStorage(key)).toThrow(/key/i);
    },
  );
});

describe('memoryLockoutStorage', () => {
  it('round-trips and clears', async () => {
    const s = memoryLockoutStorage();
    expect(await s.read()).toBeNull();
    await s.write({ failureCount: 1, lockedUntil: null });
    expect(await s.read()).toEqual({ failureCount: 1, lockedUntil: null });
    await s.clear();
    expect(await s.read()).toBeNull();
  });
});
