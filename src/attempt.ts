/**
 * attempt(verify) — the one path a secret check takes.
 *
 * The library never sees the secret. The app's `verify` checks it and answers
 * with one of three results; this decides what each result does to the
 * counter. Kept free of React so every rule is tested directly.
 */
import {
  DEFAULT_LOCKOUT_POLICY,
  LockoutPolicy,
  LockoutState,
  NO_LOCKOUT,
  evaluateLockout,
  recordFailure,
} from './lockout';
import type { LockoutStorage } from './storage';

/**
 * What the app's verify reports.
 *
 *   'ok'            correct — resets the counter and unlocks
 *   'wrong-secret'  the user typed the wrong thing — counts
 *   'unavailable'   not the user's fault (corrupt file, hardware) — does not count
 */
export type VerifyResult = 'ok' | 'wrong-secret' | 'unavailable';

/**
 * What attempt() reports. The two extra values mean verify was never called:
 *
 *   'locked-out'  a wait is still running
 *   'busy'        another attempt has not finished
 */
export type AttemptOutcome = VerifyResult | 'locked-out' | 'busy';

export type Verify = () => Promise<VerifyResult>;

export interface AttempterDeps {
  storage: LockoutStorage;
  policy?: LockoutPolicy;
  now: () => number;
  getState: () => LockoutState;
  setState: (state: LockoutState) => void;
  onUnlocked: () => void;
  logger?: { log(message: string): void };
}

const RESULTS: readonly VerifyResult[] = ['ok', 'wrong-secret', 'unavailable'];

export function createAttempter(deps: AttempterDeps): (verify: Verify) => Promise<AttemptOutcome> {
  // Two attempts in flight would both read the same count and each write
  // count + 1 — two wrong tries recorded as one.
  let inFlight = false;

  return async (verify) => {
    if (inFlight) return 'busy';
    if (evaluateLockout(deps.getState(), deps.now()).isLockedOut) return 'locked-out';

    inFlight = true;
    try {
      // A throw propagates and records nothing. Counting it would lock users
      // out over an app bug; calling it 'unavailable' here would hide one.
      const result = await verify();
      if (!RESULTS.includes(result)) {
        throw new Error(
          `lock-gate: verify must return ${RESULTS.join(' | ')}, got ${String(result)}`,
        );
      }

      if (result === 'ok') {
        deps.setState(NO_LOCKOUT);
        await save(() => deps.storage.clear());
        deps.onUnlocked();
      } else if (result === 'wrong-secret') {
        const next = recordFailure(
          deps.getState(),
          deps.now(),
          deps.policy ?? DEFAULT_LOCKOUT_POLICY,
        );
        // Memory first: if the write fails, this session still enforces it.
        deps.setState(next);
        await save(() => deps.storage.write(next));
      }
      return result;
    } finally {
      inFlight = false;
    }
  };

  async function save(op: () => Promise<void>): Promise<void> {
    try {
      await op();
    } catch (error) {
      deps.logger?.log(
        `Could not save the attempt counter: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
