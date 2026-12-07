/**
 * resetToSetup — the way back to first run, after the app has erased its
 * secret. The old counter belongs to a secret that no longer exists, so it
 * must not follow the user into the new one.
 */
import { resetToSetup, ResetDeps } from './reset';
import { LockoutState, NO_LOCKOUT } from './lockout';
import type { LockStatus } from './resume';
import { memoryLockoutStorage } from './storage';

function setup(initial: LockoutState, overrides: Partial<ResetDeps> = {}) {
  let state = initial;
  let status: LockStatus = 'unlocked';
  const storage = memoryLockoutStorage();
  const logger = { log: jest.fn() };
  const deps: ResetDeps = {
    storage,
    setState: (s) => {
      state = s;
    },
    setStatus: (s) => {
      status = s;
    },
    logger,
    ...overrides,
  };
  return { deps, storage, logger, state: () => state, status: () => status };
}

describe('resetToSetup', () => {
  it("clears the counter in memory and in storage, then moves to 'setup'", async () => {
    const t = setup({ failureCount: 6, lockedUntil: 9_999_999 });
    await t.storage.write(t.state());

    await resetToSetup(t.deps);

    expect(t.state()).toEqual(NO_LOCKOUT);
    expect(await t.storage.read()).toBeNull();
    expect(t.status()).toBe('setup');
  });

  it("still moves to 'setup' when storage cannot be cleared, and says why", async () => {
    const t = setup(
      { failureCount: 2, lockedUntil: null },
      {
        storage: {
          read: async () => null,
          write: async () => {},
          clear: async () => {
            throw new Error('keystore gone');
          },
        },
      },
    );

    await resetToSetup(t.deps);

    // The secret is already erased; refusing here would strand the user.
    expect(t.state()).toEqual(NO_LOCKOUT);
    expect(t.status()).toBe('setup');
    expect(t.logger.log).toHaveBeenCalledWith(expect.stringContaining('keystore gone'));
  });
});
