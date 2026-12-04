/**
 * useUnlock — everything an unlock screen needs, and nothing it draws.
 */
import { useEffect, useState } from 'react';
import type { AttemptOutcome, Verify } from './attempt';
import { evaluateLockout, lockoutDelayMs } from './lockout';
import { useLock } from './LockProvider';

export interface UnlockState {
  isLockedOut: boolean;
  /** Time left in the current wait. Updates every second while locked out. */
  remainingMs: number;
  /** Length of the current wait, for a progress bar. 0 when not locked out. */
  totalMs: number;
  /** Epoch ms the current wait ends, or null. */
  lockedUntil: number | null;
  /** Consecutive wrong attempts. */
  failureCount: number;
  /** Attempts left before the first wait. */
  freeAttemptsLeft: number;
  /** Runs the app's check. Refuses before calling verify while locked out. */
  attempt: (verify: Verify) => Promise<AttemptOutcome>;
}

export const useUnlock = (): UnlockState => {
  const { lockoutState, lockoutPolicy, attempt } = useLock();
  const [, setTick] = useState(0);

  // Read at render, so the first locked frame is already correct; the tick
  // only schedules the next repaint.
  const verdict = evaluateLockout(lockoutState, Date.now());

  useEffect(() => {
    if (!verdict.isLockedOut) return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [verdict.isLockedOut, lockoutState]);

  return {
    isLockedOut: verdict.isLockedOut,
    remainingMs: verdict.remainingMs,
    totalMs: verdict.isLockedOut ? lockoutDelayMs(lockoutState.failureCount, lockoutPolicy) : 0,
    lockedUntil: lockoutState.lockedUntil,
    failureCount: lockoutState.failureCount,
    freeAttemptsLeft: Math.max(0, lockoutPolicy.freeAttempts - lockoutState.failureCount),
    attempt,
  };
};
