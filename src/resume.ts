/**
 * What happens when the app comes back to the foreground — as a pure function.
 *
 * LockProvider calls this from its AppState listener. Keeping the decision
 * here, with `now` passed in, means every branch is testable without a
 * device, a clock or React Native.
 */
import { shouldAutoLock } from './lockout';

export type LockStatus =
  /** Reading persisted setup state. Nothing is mounted yet. */
  | 'checking'
  /** No secret exists yet — onboarding must be reachable, so children render. */
  | 'setup'
  /** A secret exists and has not been entered. Children are NOT mounted. */
  | 'locked'
  | 'unlocked';

export interface ResumeInput {
  status: LockStatus;
  /** Epoch ms the app left the foreground, or null if it never left. */
  backgroundedAt: number | null;
  now: number;
  /** Reasons for every active auto-lock hold. */
  holds: readonly string[];
  graceMs: number;
}

export type ResumeDecision =
  | { lock: true; reason: 'grace-elapsed' }
  | { lock: false; reason: 'not-unlocked' | 'held' | 'within-grace' };

export function decideOnResume({
  status,
  backgroundedAt,
  now,
  holds,
  graceMs,
}: ResumeInput): ResumeDecision {
  if (status !== 'unlocked') return { lock: false, reason: 'not-unlocked' };

  // The app itself opened a picker, a share sheet or a viewer. The user has
  // not left — they are inside something the app launched. Do not lock, and
  // do not paper over it by lengthening the grace period, which would also let
  // a genuine departure go unlocked.
  if (holds.length > 0) return { lock: false, reason: 'held' };

  if (!shouldAutoLock(backgroundedAt, now, graceMs)) return { lock: false, reason: 'within-grace' };

  return { lock: true, reason: 'grace-elapsed' };
}

/**
 * Which callback a status change fires. A cold start into 'locked' is not a
 * lock event — nothing was open to close.
 */
export function lockTransition(from: LockStatus, to: LockStatus): 'lock' | 'unlock' | null {
  if (from === 'unlocked' && to === 'locked') return 'lock';
  if (from !== 'unlocked' && to === 'unlocked') return 'unlock';
  return null;
}
