/**
 * The demo's own secret check. The library never sees any of this: it only
 * receives the VerifyResult each function returns.
 *
 * Secrets are stored as a SHA-256 hash so the plain pattern or passphrase is
 * never written down. That is all it buys: a 3×3 pattern has under 400,000
 * possibilities and a fast hash does not slow a guesser down. A real app
 * should derive a key with a slow KDF, or use a key envelope.
 *
 * The hashes live in files in the app's documents folder, next to the
 * library's own counter, so the whole demo is deleted with the app. Kept in
 * the Keychain instead, they would survive a reinstall on iOS while the
 * counter started fresh — free guesses against a secret that never went away.
 */
import * as Crypto from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import type { VerifyResult } from 'react-native-lock-gate';

const PATTERN_FILE = 'lock-gate-demo.pattern';
const PASSPHRASE_FILE = 'lock-gate-demo.passphrase';

const file = (name: string) => new File(Paths.document, name);
const readSaved = async (name: string) => {
  const f = file(name);
  return f.exists ? f.text() : null;
};

const hash = (value: string) =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, value);

const patternValue = (dots: number[]) => `pattern:${dots.join('-')}`;
const passphraseValue = (text: string) => `passphrase:${text}`;

export async function isSetUp(): Promise<boolean> {
  return file(PATTERN_FILE).exists && file(PASSPHRASE_FILE).exists;
}

export async function saveSecrets(dots: number[], passphrase: string): Promise<void> {
  await file(PATTERN_FILE).write(await hash(patternValue(dots)));
  await file(PASSPHRASE_FILE).write(await hash(passphraseValue(passphrase)));
}

/** Deletes both secrets. resetToSetup() clears the wrong-try counter. */
export async function resetSecrets(): Promise<void> {
  for (const name of [PATTERN_FILE, PASSPHRASE_FILE]) {
    const f = file(name);
    if (f.exists) f.delete();
  }
}

export const verifyPattern = (dots: number[]) => check(PATTERN_FILE, patternValue(dots));
export const verifyPassphrase = (text: string) => check(PASSPHRASE_FILE, passphraseValue(text));

async function check(name: string, value: string): Promise<VerifyResult> {
  let saved: string | null;
  try {
    saved = await readSaved(name);
  } catch {
    // The store could not be read: not the user's fault, so not counted.
    return 'unavailable';
  }
  if (saved === null) return 'unavailable';
  return (await hash(value)) === saved ? 'ok' : 'wrong-secret';
}
