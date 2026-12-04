/**
 * Screen 2 — lockout and auto-lock policy.
 *
 * Every function under test is pure and takes `now`, so each boundary is
 * asserted exactly rather than approximated with timers.
 */
import {
  LOCKOUT_FREE_ATTEMPTS,
  LOCKOUT_SCHEDULE_MS,
  DEFAULT_LOCKOUT_POLICY,
  validateLockoutPolicy,
  AUTO_LOCK_GRACE_MS,
  NO_LOCKOUT,
  lockoutDelayMs,
  evaluateLockout,
  recordFailure,
  shouldAutoLock,
  formatRemaining,
} from './lockout';
import type { LockoutPolicy } from './lockout';

const T = 1_000_000; // arbitrary "now"

describe('lockoutDelayMs — the schedule', () => {
  it.each([
    [1, 0],
    [2, 0],
    [3, 0],
    [4, 0],
  ])('attempt %i is free', (count, expected) => {
    expect(lockoutDelayMs(count)).toBe(expected);
  });

  it.each([
    [5, 30_000],
    [6, 60_000],
    [7, 5 * 60_000],
    [8, 15 * 60_000],
    [9, 30 * 60_000],
  ])('failure %i locks for %ims', (count, expected) => {
    expect(lockoutDelayMs(count)).toBe(expected);
  });

  it.each([[10], [11], [50], [1000]])('caps at 30 minutes from failure %i', (count) => {
    expect(lockoutDelayMs(count)).toBe(30 * 60_000);
  });

  it('the free allowance is the documented number', () => {
    expect(LOCKOUT_FREE_ATTEMPTS).toBe(4);
    expect(lockoutDelayMs(LOCKOUT_FREE_ATTEMPTS)).toBe(0);
    expect(lockoutDelayMs(LOCKOUT_FREE_ATTEMPTS + 1)).toBeGreaterThan(0);
  });
});

describe('recordFailure', () => {
  it('does not lock during the free attempts', () => {
    let state = NO_LOCKOUT;
    for (let i = 0; i < LOCKOUT_FREE_ATTEMPTS; i++) {
      state = recordFailure(state, T);
    }
    expect(state.failureCount).toBe(4);
    expect(state.lockedUntil).toBeNull();
    expect(evaluateLockout(state, T).isLockedOut).toBe(false);
  });

  it('locks on the fifth failure for 30 seconds', () => {
    let state = NO_LOCKOUT;
    for (let i = 0; i < 5; i++) state = recordFailure(state, T);

    expect(state.failureCount).toBe(5);
    expect(state.lockedUntil).toBe(T + 30_000);
  });

  it('escalates on each further failure', () => {
    let state = NO_LOCKOUT;
    for (let i = 0; i < 6; i++) state = recordFailure(state, T);
    expect(state.lockedUntil).toBe(T + 60_000);

    state = recordFailure(state, T);
    expect(state.lockedUntil).toBe(T + 5 * 60_000);
  });

  it('never returns a destructive instruction — it only counts and defers', () => {
    // Guards the "never wipes data" requirement at the only place a lockout
    // decision is made: the returned shape can express nothing else.
    const state = recordFailure(NO_LOCKOUT, T);
    expect(Object.keys(state).sort()).toEqual(['failureCount', 'lockedUntil']);
  });
});

describe('the first frame of a lockout shows the right number', () => {
  // Regression: the unlock screen seeded `now` at mount and only refreshed it
  // on the interval, so the first locked frame computed
  // `lockedUntil - mountTime` and showed the tier PLUS the time the screen had
  // been open — a 30s lock read "2 minutes", a 1m lock read "5 minutes".
  // Evaluated at the instant the lock is written, remaining must equal the
  // tier exactly.
  it.each([
    [5, 30_000, '30 seconds'],
    [6, 60_000, '1 minute'],
    [7, 5 * 60_000, '5 minutes'],
    [8, 15 * 60_000, '15 minutes'],
    [9, 30 * 60_000, '30 minutes'],
  ])('failure %i reads exactly %ims at t=0', (failures, expectedMs, expectedText) => {
    let state = NO_LOCKOUT;
    for (let i = 0; i < failures; i++) state = recordFailure(state, T);

    const v = evaluateLockout(state, T);

    expect(v.remainingMs).toBe(expectedMs);
    expect(formatRemaining(v.remainingMs)).toBe(expectedText);
  });

  it('never shows a value larger than the tier, whenever it is evaluated', () => {
    let state = NO_LOCKOUT;
    for (let i = 0; i < 5; i++) state = recordFailure(state, T);

    // Any later evaluation is smaller, never larger. Monotonic decrease.
    const readings = [0, 1000, 5000, 29_000].map(
      (offset) => evaluateLockout(state, T + offset).remainingMs,
    );
    expect(readings).toEqual([30_000, 29_000, 25_000, 1000]);
    for (let i = 1; i < readings.length; i++) {
      expect(readings[i]).toBeLessThan(readings[i - 1]);
    }
  });
});

describe('the lock engages on the failure that crosses the threshold', () => {
  it('is locked immediately after the 5th failure, not on the 6th attempt', () => {
    let state = NO_LOCKOUT;
    for (let i = 0; i < 4; i++) state = recordFailure(state, T);
    expect(evaluateLockout(state, T).isLockedOut).toBe(false);

    state = recordFailure(state, T);

    // No further attempt is needed for the lock to be in force.
    expect(evaluateLockout(state, T).isLockedOut).toBe(true);
    expect(state.failureCount).toBe(5);
  });
});

describe('evaluateLockout — boundaries', () => {
  const locked = { failureCount: 5, lockedUntil: T + 30_000 };

  it('is locked one millisecond before expiry', () => {
    const v = evaluateLockout(locked, T + 29_999);
    expect(v.isLockedOut).toBe(true);
    expect(v.remainingMs).toBe(1);
  });

  it('is free exactly at expiry', () => {
    expect(evaluateLockout(locked, T + 30_000).isLockedOut).toBe(false);
  });

  it('is free after expiry', () => {
    expect(evaluateLockout(locked, T + 30_001).isLockedOut).toBe(false);
  });

  it('is free when nothing is recorded', () => {
    expect(evaluateLockout(NO_LOCKOUT, T).isLockedOut).toBe(false);
  });

  it('a failure count alone does not lock — only an expiry does', () => {
    expect(evaluateLockout({ failureCount: 3, lockedUntil: null }, T).isLockedOut).toBe(false);
  });
});

describe('reset on success', () => {
  it('clearing returns to the free state', () => {
    let state = NO_LOCKOUT;
    for (let i = 0; i < 8; i++) state = recordFailure(state, T);
    expect(state.failureCount).toBe(8);

    // A successful unlock clears the record; the next failure starts again.
    const afterSuccess = NO_LOCKOUT;
    expect(evaluateLockout(afterSuccess, T).isLockedOut).toBe(false);
    expect(recordFailure(afterSuccess, T).lockedUntil).toBeNull();
  });
});

describe('persistence across a relaunch', () => {
  it('survives a serialise/deserialise round trip', () => {
    // This is exactly what PreAuthStorage does: JSON in SecureStore. A
    // force-close must not reset the count.
    let state = NO_LOCKOUT;
    for (let i = 0; i < 7; i++) state = recordFailure(state, T);

    const restored = JSON.parse(JSON.stringify(state));

    expect(restored).toEqual(state);
    expect(evaluateLockout(restored, T + 1000).isLockedOut).toBe(true);
    expect(evaluateLockout(restored, T + 5 * 60_000).isLockedOut).toBe(false);
  });

  it('a lockout that expired while the app was closed is over on relaunch', () => {
    const state = { failureCount: 5, lockedUntil: T + 30_000 };
    expect(evaluateLockout(state, T + 60_000).isLockedOut).toBe(false);
  });
});

describe('shouldAutoLock', () => {
  it('does not lock when the app was never backgrounded', () => {
    expect(shouldAutoLock(null, T)).toBe(false);
  });

  it('does not lock just under the grace period', () => {
    expect(shouldAutoLock(T, T + AUTO_LOCK_GRACE_MS - 1)).toBe(false);
  });

  it('locks exactly at the grace period', () => {
    expect(shouldAutoLock(T, T + AUTO_LOCK_GRACE_MS)).toBe(true);
  });

  it('locks past the grace period', () => {
    expect(shouldAutoLock(T, T + AUTO_LOCK_GRACE_MS + 1)).toBe(true);
  });

  it('honours an overridden grace period, for testing on a device', () => {
    expect(shouldAutoLock(T, T + 1999, 2000)).toBe(false);
    expect(shouldAutoLock(T, T + 2000, 2000)).toBe(true);
  });

  it('defaults to the single shared constant', () => {
    // Paired with the constant on purpose: lowering one for a device test
    // without lowering the other fails here, so a temporary value cannot be
    // left in by accident.
    expect(AUTO_LOCK_GRACE_MS).toBe(15000);
  });
});

describe('formatRemaining', () => {
  it.each([
    [1000, '1 second'],
    [2000, '2 seconds'],
    [30_000, '30 seconds'],
    [59_000, '59 seconds'],
    [60_000, '1 minute'],
    [5 * 60_000, '5 minutes'],
    [30 * 60_000, '30 minutes'],
  ])('formats %ims as %s', (ms, expected) => {
    expect(formatRemaining(ms)).toBe(expected);
  });

  it('rounds up so the countdown never shows zero while still locked', () => {
    expect(formatRemaining(1)).toBe('1 second');
  });
});

describe('a custom lockout policy', () => {
  const strict: LockoutPolicy = { freeAttempts: 3, delaysMs: [60_000, 300_000] };

  it('locks on the attempt after the free ones', () => {
    expect(lockoutDelayMs(3, strict)).toBe(0);
    expect(lockoutDelayMs(4, strict)).toBe(60_000);
  });

  it('repeats its last delay', () => {
    expect(lockoutDelayMs(5, strict)).toBe(300_000);
    expect(lockoutDelayMs(40, strict)).toBe(300_000);
  });

  it('allows no free attempts', () => {
    expect(lockoutDelayMs(1, { freeAttempts: 0, delaysMs: [5_000] })).toBe(5_000);
  });

  it('is what recordFailure applies', () => {
    let state = NO_LOCKOUT;
    for (let i = 0; i < 4; i++) state = recordFailure(state, T, strict);
    expect(state).toEqual({ failureCount: 4, lockedUntil: T + 60_000 });
  });

  it('defaults to the built-in schedule when omitted', () => {
    expect(DEFAULT_LOCKOUT_POLICY).toEqual({
      freeAttempts: LOCKOUT_FREE_ATTEMPTS,
      delaysMs: LOCKOUT_SCHEDULE_MS,
    });
  });
});

describe('validateLockoutPolicy — throws rather than guessing', () => {
  it('accepts the default and the README examples', () => {
    expect(() => validateLockoutPolicy(DEFAULT_LOCKOUT_POLICY)).not.toThrow();
    expect(() => validateLockoutPolicy({ freeAttempts: 5, delaysMs: [30_000] })).not.toThrow();
    expect(() =>
      validateLockoutPolicy({ freeAttempts: 0, delaysMs: [5_000, 60_000, 3_600_000] }),
    ).not.toThrow();
  });

  it.each([
    ['negative free attempts', { freeAttempts: -1, delaysMs: [1] }],
    ['fractional free attempts', { freeAttempts: 2.5, delaysMs: [1] }],
    ['NaN free attempts', { freeAttempts: NaN, delaysMs: [1] }],
    ['no delays', { freeAttempts: 3, delaysMs: [] }],
    ['a zero delay', { freeAttempts: 3, delaysMs: [30_000, 0] }],
    ['a negative delay', { freeAttempts: 3, delaysMs: [-5] }],
    ['an infinite delay', { freeAttempts: 3, delaysMs: [Infinity] }],
  ])('rejects %s', (_label, policy) => {
    expect(() => validateLockoutPolicy(policy)).toThrow(/lockout/i);
  });
});
