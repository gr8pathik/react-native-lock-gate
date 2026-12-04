/**
 * Lockout and auto-lock policy — one home, per "one computation, one home".
 *
 * Every function here is pure and takes `now` as a parameter. Nothing reads the
 * clock, so every boundary is testable and the same decision is reachable from
 * the hook, the screen and the tests without three copies drifting apart.
 *
 * NOTE ON PLACEMENT. Failure state must live OUTSIDE anything the secret
 * unlocks. If the secret derives the key to an encrypted store, a wrong secret
 * fails before that store opens — so a counter kept inside it could never be
 * incremented by the failures it exists to count.
 */

/** Failures allowed before any delay is imposed. */
export const LOCKOUT_FREE_ATTEMPTS = 4;

/**
 * Delay imposed on the Nth failure, from the 5th onwards. The last entry is
 * the cap: every further failure repeats it.
 *
 *   5th -> 30s   6th -> 1m   7th -> 5m   8th -> 15m   9th+ -> 30m
 */
export const LOCKOUT_SCHEDULE_MS: readonly number[] = [
  30_000,
  60_000,
  5 * 60_000,
  15 * 60_000,
  30 * 60_000,
];

/**
 * Grace period before backgrounding the app locks it.
 *
 * The only definition — LockProvider takes it as its default. Drop it to 1000-2000 to test the lock without waiting, and
 * move the assertion in lockout.test.ts with it; they fail together on
 * purpose so a temporary value cannot be left in by accident.
 */
export const AUTO_LOCK_GRACE_MS = 15_000;

export interface LockoutState {
  /** Consecutive failures. Reset to 0 only on a successful unlock. */
  failureCount: number;
  /** Epoch ms the lockout expires, or null when not locked out. */
  lockedUntil: number | null;
}

export const NO_LOCKOUT: LockoutState = { failureCount: 0, lockedUntil: null };

export interface LockoutVerdict {
  isLockedOut: boolean;
  /** Milliseconds still to wait. 0 when not locked out. */
  remainingMs: number;
}

/** Free attempts, then escalating waits. The last wait repeats. */
export interface LockoutPolicy {
  /** Wrong attempts allowed before the first wait. A whole number, 0 or more. */
  freeAttempts: number;
  /** Waits after that, in ms. At least one; every entry above 0. */
  delaysMs: readonly number[];
}

export const DEFAULT_LOCKOUT_POLICY: LockoutPolicy = {
  freeAttempts: LOCKOUT_FREE_ATTEMPTS,
  delaysMs: LOCKOUT_SCHEDULE_MS,
};

/**
 * Throws on a policy that cannot be enforced as written. A guessed fallback
 * would be a lockout the app never asked for — weaker or stricter — with
 * nothing to say so.
 */
export function validateLockoutPolicy(policy: LockoutPolicy): void {
  const { freeAttempts, delaysMs } = policy;
  if (!Number.isInteger(freeAttempts) || freeAttempts < 0) {
    throw new Error(`lockout.freeAttempts must be a whole number >= 0, got ${freeAttempts}`);
  }
  if (delaysMs.length === 0) {
    throw new Error('lockout.delaysMs needs at least one delay');
  }
  for (const delay of delaysMs) {
    if (!Number.isFinite(delay) || delay <= 0) {
      throw new Error(`lockout.delaysMs entries must be finite and > 0, got ${delay}`);
    }
  }
}

/**
 * How long the Nth consecutive failure locks the user out.
 * Returns 0 for the free attempts; caps at the last scheduled delay.
 */
export function lockoutDelayMs(
  failureCount: number,
  policy: LockoutPolicy = DEFAULT_LOCKOUT_POLICY,
): number {
  if (failureCount <= policy.freeAttempts) return 0;

  const index = failureCount - policy.freeAttempts - 1;
  return policy.delaysMs[Math.min(index, policy.delaysMs.length - 1)];
}

/**
 * Whether the user may attempt an unlock, and how long is left if not.
 *
 * A pure function of the three inputs — no clock, no storage, no side effects.
 */
export function evaluateLockout(state: LockoutState, now: number): LockoutVerdict {
  if (state.lockedUntil === null || state.lockedUntil <= now) {
    return { isLockedOut: false, remainingMs: 0 };
  }
  return { isLockedOut: true, remainingMs: state.lockedUntil - now };
}

/**
 * The state after one more failed attempt.
 *
 * Never destructive: this only ever increments a counter and sets a future
 * timestamp. There is no branch anywhere in this module that deletes data.
 */
export function recordFailure(
  state: LockoutState,
  now: number,
  policy: LockoutPolicy = DEFAULT_LOCKOUT_POLICY,
): LockoutState {
  const failureCount = state.failureCount + 1;
  const delay = lockoutDelayMs(failureCount, policy);

  return {
    failureCount,
    lockedUntil: delay > 0 ? now + delay : null,
  };
}

/** Whether a backgrounded app should now be locked. */
export function shouldAutoLock(
  backgroundedAt: number | null,
  now: number,
  graceMs: number = AUTO_LOCK_GRACE_MS,
): boolean {
  if (backgroundedAt === null) return false;
  return now - backgroundedAt >= graceMs;
}

/** "30 seconds" / "4 minutes" — for the countdown on the unlock screen. */
export function formatRemaining(remainingMs: number): string {
  const seconds = Math.ceil(remainingMs / 1000);
  if (seconds < 60) return `${seconds} second${seconds === 1 ? '' : 's'}`;

  const minutes = Math.ceil(seconds / 60);
  return `${minutes} minute${minutes === 1 ? '' : 's'}`;
}
