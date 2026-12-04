/**
 * @myvault/lock-gate
 *
 * A headless app lock for React Native: a gate above navigation, an
 * escalating lockout policy, and background auto-lock with holds for activity
 * the app itself started. The app supplies every pixel and verifies the
 * secret; this package owns only the rules.
 *
 * Working name for publication: expo-lock-gate.
 */
export {
  LOCKOUT_FREE_ATTEMPTS,
  LOCKOUT_SCHEDULE_MS,
  DEFAULT_LOCKOUT_POLICY,
  AUTO_LOCK_GRACE_MS,
  NO_LOCKOUT,
  lockoutDelayMs,
  evaluateLockout,
  recordFailure,
  validateLockoutPolicy,
  shouldAutoLock,
  formatRemaining,
} from './lockout';
export type { LockoutState, LockoutVerdict, LockoutPolicy } from './lockout';

export {
  secureStoreLockoutStorage,
  memoryLockoutStorage,
  DEFAULT_LOCKOUT_STORAGE_KEY,
} from './storage';
export type { LockoutStorage } from './storage';

export { createAttempter } from './attempt';
export type { VerifyResult, AttemptOutcome, Verify, AttempterDeps } from './attempt';

export { useUnlock } from './useUnlock';
export type { UnlockState } from './useUnlock';

export { decideOnResume, lockTransition } from './resume';
export type { LockStatus, ResumeInput, ResumeDecision } from './resume';

export { LockProvider, useLock, useAutoLockSuppression } from './LockProvider';
export type { LockProviderProps, LockContextValue, LockLogger } from './LockProvider';

export { LockGate } from './LockGate';
export type { LockGateProps } from './LockGate';

export { useExternalActivity, RELEASE_TAIL_MS } from './useExternalActivity';
