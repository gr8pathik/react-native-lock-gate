/**
 * attempt(verify) — the one path a secret check takes.
 *
 * The rules that matter for security are asserted directly: verify is never
 * called while locked out or while another attempt is running, and only
 * 'wrong-secret' moves the counter.
 */
import { createAttempter, AttempterDeps, VerifyResult } from './attempt';
import { LockoutState, NO_LOCKOUT } from './lockout';
import { memoryLockoutStorage, LockoutStorage } from './storage';

const T = 1_000_000;

function setup(overrides: Partial<AttempterDeps> = {}, initial: LockoutState = NO_LOCKOUT) {
  let state = initial;
  const storage = memoryLockoutStorage();
  const onUnlocked = jest.fn();
  const logger = { log: jest.fn() };
  const deps: AttempterDeps = {
    storage,
    now: () => T,
    getState: () => state,
    setState: (s) => {
      state = s;
    },
    onUnlocked,
    logger,
    ...overrides,
  };
  return { attempt: createAttempter(deps), state: () => state, storage, onUnlocked, logger };
}

const says = (r: VerifyResult) => jest.fn(async () => r);

describe('attempt — outcomes', () => {
  it("'ok' resets the counter, clears storage and unlocks", async () => {
    const t = setup({}, { failureCount: 3, lockedUntil: null });
    await t.storage.write(t.state());
    expect(await t.attempt(says('ok'))).toBe('ok');
    expect(t.state()).toEqual(NO_LOCKOUT);
    expect(await t.storage.read()).toBeNull();
    expect(t.onUnlocked).toHaveBeenCalledTimes(1);
  });

  it("'wrong-secret' counts and persists", async () => {
    const t = setup();
    expect(await t.attempt(says('wrong-secret'))).toBe('wrong-secret');
    expect(t.state()).toEqual({ failureCount: 1, lockedUntil: null });
    expect(await t.storage.read()).toEqual({ failureCount: 1, lockedUntil: null });
    expect(t.onUnlocked).not.toHaveBeenCalled();
  });

  it("the 5th 'wrong-secret' starts the default 30 s wait", async () => {
    const t = setup({}, { failureCount: 4, lockedUntil: null });
    await t.attempt(says('wrong-secret'));
    expect(t.state()).toEqual({ failureCount: 5, lockedUntil: T + 30_000 });
  });

  it('applies a custom policy', async () => {
    const t = setup({ policy: { freeAttempts: 1, delaysMs: [7_000] } });
    await t.attempt(says('wrong-secret'));
    await t.attempt(says('wrong-secret'));
    expect(t.state()).toEqual({ failureCount: 2, lockedUntil: T + 7_000 });
  });

  it("'unavailable' changes nothing", async () => {
    const t = setup({}, { failureCount: 2, lockedUntil: null });
    expect(await t.attempt(says('unavailable'))).toBe('unavailable');
    expect(t.state()).toEqual({ failureCount: 2, lockedUntil: null });
    expect(await t.storage.read()).toBeNull();
    expect(t.onUnlocked).not.toHaveBeenCalled();
  });
});

describe('attempt — verify is not called when it must not be', () => {
  it('refuses while locked out, before calling verify', async () => {
    const t = setup({}, { failureCount: 5, lockedUntil: T + 1 });
    const verify = says('ok');
    expect(await t.attempt(verify)).toBe('locked-out');
    expect(verify).not.toHaveBeenCalled();
    expect(t.onUnlocked).not.toHaveBeenCalled();
  });

  it('allows an attempt once the wait has passed', async () => {
    const t = setup({}, { failureCount: 5, lockedUntil: T });
    expect(await t.attempt(says('ok'))).toBe('ok');
  });

  it('refuses a second attempt while one is running', async () => {
    const t = setup();
    let finish!: (r: VerifyResult) => void;
    const first = t.attempt(() => new Promise((r) => (finish = r)));
    const second = says('ok');
    expect(await t.attempt(second)).toBe('busy');
    expect(second).not.toHaveBeenCalled();
    finish('wrong-secret');
    expect(await first).toBe('wrong-secret');
    expect(t.state().failureCount).toBe(1);
  });
});

describe('attempt — failures are never turned into success', () => {
  it('a throwing verify rejects, records nothing, and frees the next attempt', async () => {
    const t = setup();
    await expect(
      t.attempt(async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(t.state()).toEqual(NO_LOCKOUT);
    expect(t.onUnlocked).not.toHaveBeenCalled();
    expect(await t.attempt(says('wrong-secret'))).toBe('wrong-secret');
  });

  it('an unknown verify result throws instead of being guessed at', async () => {
    const t = setup();
    await expect(t.attempt(async () => 'yes' as unknown as VerifyResult)).rejects.toThrow(/verify/);
    expect(t.onUnlocked).not.toHaveBeenCalled();
  });

  it('a storage write failure still counts the attempt in memory', async () => {
    const broken: LockoutStorage = {
      read: async () => null,
      write: async () => {
        throw new Error('disk full');
      },
      clear: async () => undefined,
    };
    const t = setup({ storage: broken });
    expect(await t.attempt(says('wrong-secret'))).toBe('wrong-secret');
    expect(t.state().failureCount).toBe(1);
    expect(t.logger.log).toHaveBeenCalledWith(expect.stringMatching(/could not save/i));
  });
});
