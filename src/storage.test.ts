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

import { secureStoreLockoutStorage, memoryLockoutStorage } from './storage';

beforeEach(() => store.clear());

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
