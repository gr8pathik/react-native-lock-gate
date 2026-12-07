/**
 * resetToSetup — back to first run, after the app has erased its secret.
 *
 * isSetUp() is read once, on mount, so without this the only way back to
 * 'setup' is remounting the provider. The app deletes its own secret first;
 * the library never stores one, so it has nothing of its own to erase except
 * the counter, which belonged to the old secret.
 */
import { LockoutState, NO_LOCKOUT } from './lockout';
import type { LockStatus } from './resume';
import type { LockoutStorage } from './storage';

export interface ResetDeps {
  storage: LockoutStorage;
  setState: (state: LockoutState) => void;
  setStatus: (status: LockStatus) => void;
  logger?: { log(message: string): void };
}

export async function resetToSetup(deps: ResetDeps): Promise<void> {
  deps.setState(NO_LOCKOUT);
  try {
    await deps.storage.clear();
  } catch (error) {
    // Still go to setup: the secret is already gone, and refusing would leave
    // the user with no secret and no way to make one.
    deps.logger?.log(
      `Could not clear the attempt counter: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  deps.setStatus('setup');
}
