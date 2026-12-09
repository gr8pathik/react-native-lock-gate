<p align="center">
  <img src="assets/lock-gate-hero.svg" width="100%" alt="react-native-lock-gate: you design the lock screen, the library decides when it shows" />
</p>

# react-native-lock-gate

> Version 0.x: a minor release may still change the API.

**A headless app lock for React Native and Expo.** You draw the lock screen and check the secret.
The library decides _when_ the app locks, _how long_ to wait after wrong tries, and _when not_ to lock.

## Why

| Common lock bug                                             | What this library does                                                    |
| ----------------------------------------------------------- | ------------------------------------------------------------------------- |
| Private content flashes for a frame when the app returns    | The gate sits **above** navigation: while locked, your app is not mounted |
| Opening a file picker sends the user to the lock screen     | **Holds**: your app says "I sent them away, don't lock"                   |
| Unlimited guesses at a 4–6 digit PIN                        | **Waits that grow**: 4 free tries, then 30 s, 1 min … 30 min              |
| A device error counts as a wrong PIN                        | Your check says **why** it failed; only a real wrong secret counts        |
| The library stores the PIN, so encryption keys can't use it | **You verify.** The library never sees, stores or logs the secret         |

<details>
<summary><b>How it compares</b></summary>

|                                                          | react-native-lock-gate | expo-with-pincode     | react-native-secure-pin-code | expo-local-authentication |
| -------------------------------------------------------- | ---------------------- | --------------------- | ---------------------------- | ------------------------- |
| You design the screen                                    | ✅                     | ✅                    | Partly                       | System prompt             |
| Gate above navigation                                    | ✅                     | ❌ per-screen wrapper | ❌                           | ❌                        |
| Escalating waits                                         | ✅                     | ❌                    | Fixed wait                   | ❌                        |
| Auto-lock on background                                  | ✅                     | Partly                | ❌                           | ❌                        |
| Holds for pickers / share sheets                         | ✅                     | ❌                    | ❌                           | ❌                        |
| Works with any verifier (encryption, server, biometrics) | ✅                     | ❌ stores the PIN     | ❌ stores the PIN            | —                         |

</details>

## Install

```sh
npm install react-native-lock-gate
npx expo install expo-file-system   # where the wrong-try counter is kept
```

No native code of its own. Without Expo, see [Storage](#storage) for bringing your own.

## Quick start

**1. Wrap the app once, above your navigator.**

```tsx
// app/_layout.tsx
import { LockProvider, LockGate } from 'react-native-lock-gate';

export default function RootLayout() {
  return (
    <LockProvider isSetUp={hasSecret} onLock={() => database.close()}>
      <LockGate unlockScreen={<MyUnlockScreen />}>
        <Stack />
      </LockGate>
    </LockProvider>
  );
}
```

**2. Write your unlock screen, any way you like.**

```tsx
import { useUnlock, formatRemaining } from 'react-native-lock-gate';

function MyUnlockScreen() {
  const { isLockedOut, remainingMs, attempt } = useUnlock();

  if (isLockedOut) return <Text>Try again in {formatRemaining(remainingMs)}</Text>;

  return (
    <PinPad
      onDone={(pin) => attempt(async () => ((await checkPin(pin)) ? 'ok' : 'wrong-secret'))}
    />
  );
}
```

**3. Hold the lock open when your app sends the user somewhere.**

```tsx
const withHold = useExternalActivity();
const file = await withHold('document picker', () => DocumentPicker.getDocumentAsync());
```

That's the whole integration.

## How it works

### Four states

```
           isSetUp() = false                    isSetUp() = true
 checking ───────────────────▶ setup   checking ─────────────────▶ locked
                                                                    │  ▲
                                         attempt() returns 'ok'     │  │  lockNow(), or
                                                                    ▼  │  back after 15 s
                                                                  unlocked
```

| Status     | `LockGate` shows            |
| ---------- | --------------------------- |
| `checking` | nothing, so nothing flashes |
| `setup`    | your app (onboarding)       |
| `locked`   | only your unlock screen     |
| `unlocked` | your app                    |

### You verify, the library counts

The library never sees the secret. Your function checks it and answers with one of three results:

| Your check returns | Meaning                                                  | Counts as a wrong try? |
| ------------------ | -------------------------------------------------------- | ---------------------- |
| `'ok'`             | Correct                                                  | No: resets and unlocks |
| `'wrong-secret'`   | The user got it wrong                                    | **Yes**                |
| `'unavailable'`    | Not the user's fault: storage unreadable, offline, error | No                     |

```
 your unlock screen ── attempt(verify) ──▶ library: locked out? → stop, verify is never called
                                                    │
                                                    ▼
                                           verify()   ← your code: PIN hash, key, server, face
                                                    │
                                                    ▼
                                           count, wait, or unlock
```

<details>
<summary><b>Four ways to verify</b></summary>

The PIN unlocks an encryption key (no stored PIN to compare):

```tsx
attempt(async () => {
  const result = await unwrapDataKey(pin);
  if (result.ok) return 'ok';
  return result.reason === 'wrong-secret' ? 'wrong-secret' : 'unavailable';
});
```

A stored hash of the PIN:

```tsx
attempt(async () => {
  const saved = await readPinHash();
  if (saved === null) return 'unavailable'; // a storage problem, not the user's fault
  return (await hashPin(pin)) === saved ? 'ok' : 'wrong-secret';
});
```

A server checks it:

```tsx
attempt(async () => {
  const res = await api.verifyPin(pin);
  if (res.status === 200) return 'ok';
  if (res.status === 401) return 'wrong-secret';
  return 'unavailable'; // offline or server error: never count it against the user
});
```

Fingerprint or face:

```tsx
attempt(async () => {
  const r = await LocalAuthentication.authenticateAsync();
  if (r.success) return 'ok';
  return r.error === 'user_cancel' ? 'unavailable' : 'wrong-secret';
});
```

**"Can't someone make `verify` return `'ok'`?"** No. `verify` is your app's code, shipped inside your
app; the user controls only what they type. And the library can't check the secret itself without
storing it, which would rule out encryption keys derived from a PIN.

</details>

### Wrong tries: waits that grow

| Wrong try | 1–4  | 5    | 6     | 7     | 8      | 9 and after |
| --------- | ---- | ---- | ----- | ----- | ------ | ----------- |
| Wait      | none | 30 s | 1 min | 5 min | 15 min | 30 min      |

The count resets **only** on a correct secret. The library never deletes data.

<details>
<summary><b>Your own policy</b></summary>

```ts
<LockProvider lockout={{ freeAttempts: 3, delaysMs: [60_000, 300_000] }} … />
```

| The app wants                                  | Pass                                                        |
| ---------------------------------------------- | ----------------------------------------------------------- |
| 3 tries, then 1 min, then 5 min every time     | `{ freeAttempts: 3, delaysMs: [60_000, 300_000] }`          |
| 5 tries, then always 30 seconds                | `{ freeAttempts: 5, delaysMs: [30_000] }`                   |
| No free tries, a short wait growing to an hour | `{ freeAttempts: 0, delaysMs: [5_000, 60_000, 3_600_000] }` |

The last wait repeats forever. The provider throws at mount on a bad policy rather than guessing:
`freeAttempts` must be a whole number ≥ 0, and `delaysMs` needs at least one entry, each > 0.

</details>

### Auto-lock and holds

```
 App leaves the foreground ──▶ note the time
 App comes back
   ├── not unlocked?          → nothing to do
   ├── a hold is active?      → stay open
   ├── away less than 15 s?   → stay open
   └── otherwise              → lock
```

Wrap every picker, share sheet and camera in `useExternalActivity()`, on both platforms.

<details>
<summary><b>Why on both platforms: iOS and Android differ</b></summary>

Walked on a real iPhone (iOS 26.3) and an Android emulator, December 2026:

| The user                              | iOS                              | Android                                    |
| ------------------------------------- | -------------------------------- | ------------------------------------------ |
| Opens a document picker               | stays `active`: no lock          | goes to `background`: locks without a hold |
| Pulls down Control Center / the shade | `inactive`: **locks after 15 s** | stays `active`: never locks                |
| Swipes home                           | locks after 15 s                 | locks after 15 s                           |

A hold is required on Android and harmless on iOS, and you can't know in advance which way a given
system screen behaves. The timer starts on `inactive` **or** `background`, because iOS sends
`inactive` first.

</details>

## Storage

The wrong-try counter is saved so that killing the app doesn't hand out fresh tries. By default it
is a small file, `lock-gate.lockout`, in your app's documents folder (`expo-file-system`). It holds
only `{ failureCount, lockedUntil }`, never the secret.

**Keep the counter where your secret is.** The file lives and dies with your app's other files:
deleting the app removes it, and if Android's Auto Backup restores your app's files on reinstall, the
counter comes back with them. If your secret lives in the iOS Keychain, which survives deleting the
app, a fresh counter would give free guesses against an old secret: keep both in files, or both in
the Keychain.

<details>
<summary><b>Adapters and your own storage</b></summary>

| Adapter                          | Where                      | Deleted with the app?                         |
| -------------------------------- | -------------------------- | --------------------------------------------- |
| `fileLockoutStorage(name)`       | the app's documents folder | Yes. **The default**                          |
| `secureStoreLockoutStorage(key)` | Keychain / Keystore        | **No on iOS**: the Keychain survives it       |
| `memoryLockoutStorage()`         | memory                     | Lost on every kill. Tests only, never ship it |

Any `{ read, write, clear }` works:

```ts
interface LockoutStorage {
  read(): Promise<LockoutState | null>;
  write(state: LockoutState): Promise<void>;
  clear(): Promise<void>;
}
```

The counter must live **outside** anything the secret unlocks: a wrong secret can't open an
encrypted store, so a counter inside one could never go up. A corrupt saved value reads as "no
state", never as a permanent lock. If `write` fails, the try still counts for this session and the
error goes to `logger`.

</details>

<details>
<summary><b>Bare React Native (no Expo)</b></summary>

Without `expo-file-system`, passing no `storage` throws at mount instead of quietly falling back to
memory. Either add Expo modules to the app (`npx install-expo-modules`) and use the default, or pass
your own `storage`. An adapter over
[`react-native-keychain`](https://github.com/oblador/react-native-keychain) is a few lines; it
survives deleting the app on iOS, so keep your secret in the Keychain too:

```ts
import * as Keychain from 'react-native-keychain';
import type { LockoutStorage } from 'react-native-lock-gate';

export function keychainLockoutStorage(service: string): LockoutStorage {
  return {
    async read() {
      const saved = await Keychain.getGenericPassword({ service });
      if (!saved) return null;
      try {
        const { failureCount, lockedUntil } = JSON.parse(saved.password);
        if (!Number.isInteger(failureCount)) return null;
        return { failureCount, lockedUntil: typeof lockedUntil === 'number' ? lockedUntil : null };
      } catch {
        return null; // a corrupt value must never lock anyone out for good
      }
    },
    async write(state) {
      await Keychain.setGenericPassword('lockout', JSON.stringify(state), { service });
    },
    async clear() {
      await Keychain.resetGenericPassword({ service });
    },
  };
}
```

Then `<LockProvider storage={keychainLockoutStorage('my-app.lockout')} …>`. Walked with
`react-native-keychain` 11.0.0 in a bare React Native 0.88 release build on an Android emulator:
five wrong tries, kill the app, relaunch, and the next try is still locked out. Not yet walked on iOS.

</details>

## Security notes

Read these before relying on it.

| Limit                                     | Detail                                                                                              |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------- |
| **The gate is UI, not encryption**        | It stops your app rendering; it encrypts nothing. Close databases and drop keys in `onLock`         |
| **Clearing app data resets the counter**  | A speed bump against someone holding the phone, not a cryptographic limit                           |
| **Backups follow your app's rules**       | The counter file is backed up and restored exactly like your app's other files                      |
| **Moving the clock forward skips a wait** | Waits use wall-clock time. Moving it back only makes them longer                                    |
| **The app-switcher snapshot**             | On Android it is taken before JavaScript hears about it. Use `FLAG_SECURE` or `expo-screen-capture` |
| **No secret handling**                    | The library never receives, stores or logs a secret. Your verifier does                             |

<details>
<summary><b>Pair it with screenshot protection</b></summary>

This library locks the app. It doesn't block screenshots, screen recording or the app-switcher
preview: that needs native code, and
[`expo-screen-capture`](https://docs.expo.dev/versions/latest/sdk/screen-capture/) already does it well.

| Threat                              | Covered by                 |
| ----------------------------------- | -------------------------- |
| Someone holding your unlocked phone | **react-native-lock-gate** |
| Guessing the secret                 | **react-native-lock-gate** |
| Screenshots and screen recording    | expo-screen-capture        |
| Content visible in the app switcher | expo-screen-capture        |

```tsx
import * as ScreenCapture from 'expo-screen-capture';

function RootLayout() {
  ScreenCapture.usePreventScreenCapture(); // blocks screenshots and recording while mounted
  useEffect(() => {
    ScreenCapture.enableAppSwitcherProtectionAsync(); // blurs the app-switcher preview
  }, []);
  return <LockProvider …>…</LockProvider>;
}
```

</details>

## API reference

<details>
<summary><b><code>&lt;LockProvider&gt;</code></b>: owns the lock state. Place it once, above your navigator</summary>

| Prop       | Type                             | Default                                   |                                                                  |
| ---------- | -------------------------------- | ----------------------------------------- | ---------------------------------------------------------------- |
| `isSetUp`  | `() => Promise<boolean>`         | required                                  | Called once on mount                                             |
| `graceMs`  | `number`                         | `15_000`                                  | Time away before locking                                         |
| `lockout`  | `LockoutPolicy`                  | 4 free, then 30 s → 30 min                | See [Wrong tries](#wrong-tries-waits-that-grow)                  |
| `storage`  | `LockoutStorage`                 | `fileLockoutStorage('lock-gate.lockout')` | Where the counter lives. Read once, on mount                     |
| `onLock`   | `() => void`                     | none                                      | The app has just locked. **Close your database, drop keys here** |
| `onUnlock` | `() => void`                     | none                                      | After a correct secret                                           |
| `logger`   | `{ log(message: string): void }` | none                                      | Decisions with reasons. Never receives secrets                   |

</details>

<details>
<summary><b><code>&lt;LockGate&gt;</code></b>: renders your unlock screen or your app</summary>

| Prop           | Type        |                                             |
| -------------- | ----------- | ------------------------------------------- |
| `unlockScreen` | `ReactNode` | Shown while `locked`                        |
| `children`     | `ReactNode` | Your app, shown while `setup` or `unlocked` |

</details>

<details>
<summary><b><code>useUnlock()</code></b>: for your unlock screen</summary>

| Returns            | Type                                                                                          |                                                |
| ------------------ | --------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `attempt(verify)`  | `(verify: () => Promise<'ok' \| 'wrong-secret' \| 'unavailable'>) => Promise<AttemptOutcome>` | Runs your check, records it, unlocks on `'ok'` |
| `isLockedOut`      | `boolean`                                                                                     | A wait is running                              |
| `remainingMs`      | `number`                                                                                      | Time left; updates every second                |
| `totalMs`          | `number`                                                                                      | Length of the current wait, for progress bars  |
| `failureCount`     | `number`                                                                                      | Wrong tries in a row                           |
| `freeAttemptsLeft` | `number`                                                                                      | Tries left before the first wait               |
| `lockedUntil`      | `number \| null`                                                                              | When the wait ends (epoch ms)                  |

`attempt` refuses **before** calling `verify` while locked out, which matters when verifying is slow
(key derivation) or rate-limited (a server). Besides your result, it can return `'locked-out'` (a wait
is running) or `'busy'` (another attempt hasn't finished); in both, `verify` was never called. If
`verify` throws, `attempt` rejects and records nothing: a throw is a bug, not a wrong secret.

</details>

<details>
<summary><b><code>useLock()</code></b>: for anywhere in the app</summary>

| Returns                    | Type                                              |                                                                                                                                                              |
| -------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `status`                   | `'checking' \| 'setup' \| 'locked' \| 'unlocked'` |                                                                                                                                                              |
| `lockNow()`                | `() => void`                                      | A "Lock now" button, or log out                                                                                                                              |
| `markUnlocked()`           | `() => void`                                      | Call when setup completes                                                                                                                                    |
| `suppressAutoLock(reason)` | `(reason: string) => () => void`                  | Start a hold. **Always call** the returned release                                                                                                           |
| `resetToSetup()`           | `() => Promise<void>`                             | "Forgot it, erase everything": delete your secret **first**, then call this. Clears the counter and returns to `setup` without firing `onLock` or `onUnlock` |

</details>

<details>
<summary><b><code>useExternalActivity()</code> and <code>useAutoLockSuppression()</code></b>: holds</summary>

```ts
const withHold = useExternalActivity();
const result = await withHold('share sheet', () => Sharing.shareAsync(uri));
```

Holds auto-lock while the promise runs, plus 1.5 s (`RELEASE_TAIL_MS`): Android can report the app
active a moment before the picker's promise resolves.

```ts
useAutoLockSuppression(form.isDirty, 'unsaved form'); // a hold for as long as the value is true
```

</details>

<details>
<summary><b>Pure functions and constants</b>: no React, no clock</summary>

`now` is always passed in, so these are easy to test and use anywhere.

| Function                                                          | Returns                                                        |
| ----------------------------------------------------------------- | -------------------------------------------------------------- |
| `evaluateLockout(state, now)`                                     | `{ isLockedOut, remainingMs }`                                 |
| `recordFailure(state, now, policy?)`                              | The next `LockoutState` after one wrong try                    |
| `lockoutDelayMs(failureCount, policy?)`                           | The wait for the Nth wrong try                                 |
| `shouldAutoLock(backgroundedAt, now, graceMs?)`                   | `boolean`                                                      |
| `decideOnResume({ status, backgroundedAt, now, holds, graceMs })` | `{ lock, reason }`                                             |
| `formatRemaining(ms)`                                             | `"30 seconds"`, `"4 minutes"` (English; translate in your app) |
| `validateLockoutPolicy(policy)`                                   | throws on a bad policy                                         |
| `lockTransition(from, to)`                                        | `'lock' \| 'unlock' \| null`                                   |

Constants: `DEFAULT_LOCKOUT_POLICY`, `DEFAULT_LOCKOUT_STORAGE_KEY` (`lock-gate.lockout`),
`LOCKOUT_FREE_ATTEMPTS` (4), `LOCKOUT_SCHEDULE_MS`, `AUTO_LOCK_GRACE_MS` (15 000), `NO_LOCKOUT`,
`RELEASE_TAIL_MS` (1 500).

</details>

## Example app

`example/` is an Expo app with two deliberately different unlock screens, a 3×3 pattern and a
passphrase, sharing **one** wrong-try counter, to prove nothing here assumes a PIN pad. Its home
screen shows the live lock state, a file picker with and without a hold, and a log of the library's
decisions.

```bash
cd example && npx expo run:android    # or: npx expo run:ios
```

It runs the compiled `dist/`, the same files npm ships. While editing the library, keep
`npm run dev` running in the repo root: it rebuilds `dist/` on every save and Metro reloads.

## Roadmap

| Version | Adds                                                                                                 |
| ------- | ---------------------------------------------------------------------------------------------------- |
| 0.1     | Everything above. Walked on a real iPhone (iOS 26.3), the iOS 27.2 simulator and an Android emulator |
| 0.2     | An optional biometric step reporting through the same `attempt`; an `onWrongAttempt` callback        |

## License

[MIT](LICENSE) © Pathik Gandhi
