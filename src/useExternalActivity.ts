/**
 * useExternalActivity — hold auto-lock open around something the app started.
 *
 * A user sitting in a document picker, share sheet or viewer that the app
 * itself launched has not left the app, and must not come back to a locked
 * screen with their selection discarded. A user who genuinely switches away
 * still locks, because the grace period is untouched — lengthening it would
 * have covered both cases indiscriminately.
 */
import { useCallback } from 'react';
import { useLock } from './LockProvider';

/**
 * The resume event and the promise resolving are a race: Android delivers
 * AppState 'active' when the picker closes, which can land just before the
 * picker's promise resolves. Releasing on a short tail rather than instantly
 * keeps the hold alive across that gap.
 */
export const RELEASE_TAIL_MS = 1500;

export function useExternalActivity(): <T>(reason: string, fn: () => Promise<T>) => Promise<T> {
  const { suppressAutoLock } = useLock();

  return useCallback(
    async <T>(reason: string, fn: () => Promise<T>): Promise<T> => {
      const release = suppressAutoLock(reason);
      try {
        return await fn();
      } finally {
        setTimeout(release, RELEASE_TAIL_MS);
      }
    },
    [suppressAutoLock],
  );
}
