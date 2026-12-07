/**
 * The demo's own secret check. The library never sees any of this: it only
 * receives the VerifyResult each function returns.
 *
 * Secrets are stored as a SHA-256 hash so the plain pattern or passphrase is
 * never written down. That is all it buys: a 3×3 pattern has under 400,000
 * possibilities and a fast hash does not slow a guesser down. A real app
 * should derive a key with a slow KDF, or use a key envelope.
 */
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { secureStoreLockoutStorage, type VerifyResult } from 'react-native-lock-gate';

const PATTERN_KEY = 'lock-gate-demo.pattern';
const PASSPHRASE_KEY = 'lock-gate-demo.passphrase';

export const lockoutStorage = secureStoreLockoutStorage('lock-gate-demo.lockout');

const hash = (value: string) =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, value);

const patternValue = (dots: number[]) => `pattern:${dots.join('-')}`;
const passphraseValue = (text: string) => `passphrase:${text}`;

export async function isSetUp(): Promise<boolean> {
  const [pattern, passphrase] = await Promise.all([
    SecureStore.getItemAsync(PATTERN_KEY),
    SecureStore.getItemAsync(PASSPHRASE_KEY),
  ]);
  return pattern !== null && passphrase !== null;
}

export async function saveSecrets(dots: number[], passphrase: string): Promise<void> {
  await SecureStore.setItemAsync(PATTERN_KEY, await hash(patternValue(dots)));
  await SecureStore.setItemAsync(PASSPHRASE_KEY, await hash(passphraseValue(passphrase)));
}

/** Deletes both secrets. resetToSetup() clears the wrong-try counter. */
export async function resetSecrets(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(PATTERN_KEY),
    SecureStore.deleteItemAsync(PASSPHRASE_KEY),
  ]);
}

export const verifyPattern = (dots: number[]) => check(PATTERN_KEY, patternValue(dots));
export const verifyPassphrase = (text: string) => check(PASSPHRASE_KEY, passphraseValue(text));

async function check(key: string, value: string): Promise<VerifyResult> {
  let saved: string | null;
  try {
    saved = await SecureStore.getItemAsync(key);
  } catch {
    // The store could not be read: not the user's fault, so not counted.
    return 'unavailable';
  }
  if (saved === null) return 'unavailable';
  return (await hash(value)) === saved ? 'ok' : 'wrong-secret';
}
