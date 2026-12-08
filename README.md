# react-native-lock-gate

> Not yet published. Until 0.1 the API may change.

**A headless app lock for React Native and Expo.**
You draw the lock screen. This library decides _when_ the app is locked, _how long_ a user must wait after wrong tries, and _when not_ to lock.

```
 Your app                                 react-native-lock-gate
 ─────────────────────────────            ─────────────────────────────
 the unlock screen (any design)    ◀──    locked or unlocked?
 checks the PIN / password / face  ──▶    right, wrong, or device problem?
                                   ◀──    wait 28 seconds · 3 free tries left
                                          auto-lock after 15 s away
                                          …but not while your file picker is open
```

---

## Status of this document

Every API below is tagged:

| Tag                | Meaning                                                  |
| ------------------ | -------------------------------------------------------- |
| ✅ **Built**       | In `src/` today, with tests                              |
| 🔜 **Planned 0.1** | Designed here, not written yet. Needed before publishing |
| 💭 **Later**       | An idea for after 0.1                                    |

---

## Why this exists

Every app holding private data needs a lock. Most get these wrong:

| Problem                                                                     | What users see                                                                | How this library handles it                                                     |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| **One-frame flash.** Locking by navigating to `/login`                      | Private content shows for a split second when the app returns                 | The gate sits **above** navigation. While locked, the app is not mounted at all |
| **Picker lock-out.** The app opens a file picker, which counts as "leaving" | The user picks a file, comes back to a lock screen, and the selection is lost | **Holds**: the app tells the lock "I sent them away, don't lock"                |
| **Brute force.** Unlimited tries                                            | Someone can guess a 4–6 digit PIN                                             | **Escalating waits**: 4 free tries, then 30 s, 1 min, 5 min, 15 min, 30 min     |
| **Broken device counted as wrong PIN**                                      | The owner is locked out while typing the correct PIN                          | The app reports **why** it failed; only a real wrong secret counts              |
| **The library owns the PIN**                                                | Can't be used with encryption where the PIN derives a key                     | **You verify.** The library never sees or stores the secret                     |

### How it compares

|                                                          | react-native-lock-gate | expo-with-pincode     | react-native-secure-pin-code | expo-local-authentication |
| -------------------------------------------------------- | ---------------------- | --------------------- | ---------------------------- | ------------------------- |
| You design the screen                                    | ✅                     | ✅                    | Partly                       | System prompt             |
| Gate above navigation                                    | ✅                     | ❌ per-screen wrapper | ❌                           | ❌                        |
| Escalating waits                                         | ✅                     | ❌                    | Fixed wait                   | ❌                        |
| Auto-lock on background                                  | ✅                     | Partly                | ❌                           | ❌                        |
| Holds for pickers / share sheets                         | ✅                     | ❌                    | ❌                           | ❌                        |
| Works with any verifier (encryption, server, biometrics) | ✅                     | ❌ stores the PIN     | ❌ stores the PIN            | —                         |

---

## Install 🔜

```sh
npm install react-native-lock-gate
npx expo install expo-secure-store   # optional: the ready-made lockout storage
```

No native code of its own, and no dependency on Expo. `expo-secure-store` is used only by the
ready-made `secureStoreLockoutStorage`; without it, pass your own `storage` (any
`{ read, write, clear }`, for example backed by `react-native-keychain`).

---

## Quick start ✅

**1. Wrap the app, once, above your navigator.**

```tsx
// app/_layout.tsx
import { LockProvider, LockGate, secureStoreLockoutStorage } from 'react-native-lock-gate';

export default function RootLayout() {
  return (
    <LockProvider
      isSetUp={async () => (await SecureStore.getItemAsync('has-pin')) === 'yes'}
      storage={secureStoreLockoutStorage('my-app-lockout')} // optional
      lockout={{ freeAttempts: 3, delaysMs: [60_000, 5 * 60_000] }} // optional
      onLock={() => database.close()}
    >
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
  const { isLockedOut, remainingMs, freeAttemptsLeft, attempt } = useUnlock();

  if (isLockedOut) {
    return <Text>Too many tries. Try again in {formatRemaining(remainingMs)}.</Text>;
  }

  return (
    <PinPad
      length={6}
      onDone={(pin) => attempt(async () => ((await checkPin(pin)) ? 'ok' : 'wrong-secret'))}
      hint={freeAttemptsLeft < 4 ? `${freeAttemptsLeft} tries before a wait` : undefined}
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

---

## Concepts

### The four states ✅

```
           isSetUp() = false                    isSetUp() = true
 checking ───────────────────▶ setup   checking ─────────────────▶ locked
                                                                    │  ▲
                                         attempt() returns 'ok'     │  │  lockNow(), or
                                                                    ▼  │  back after grace
                                                                  unlocked
```

| Status     | `LockGate` renders  | When                                                                       |
| ---------- | ------------------- | -------------------------------------------------------------------------- |
| `checking` | nothing             | Reading `isSetUp()` on launch. Rendering anything here could flash content |
| `setup`    | your app            | No secret exists yet; onboarding must be reachable                         |
| `locked`   | `unlockScreen` only | Your app is **not mounted**                                                |
| `unlocked` | your app            |                                                                            |

### Escalating lockout ✅

Two numbers describe every lockout: **how many free tries**, then **the list of waits**. The last wait repeats forever.

**The default** (used when you pass nothing):

| Wrong try #           | Wait before next try |
| --------------------- | -------------------- |
| 1–4                   | none                 |
| 5                     | 30 seconds           |
| 6                     | 1 minute             |
| 7                     | 5 minutes            |
| 8                     | 15 minutes           |
| 9 and every one after | 30 minutes           |

**Your own policy**, through the `lockout` prop:

```ts
interface LockoutPolicy {
  /** Wrong tries allowed before the first wait. */
  freeAttempts: number;
  /** Waits after that, in ms. The last one repeats for every further wrong try. */
  delaysMs: readonly number[];
}
```

| The app wants                                  | Pass                                                        |
| ---------------------------------------------- | ----------------------------------------------------------- |
| 3 tries, then 1 min, then 5 min every time     | `{ freeAttempts: 3, delaysMs: [60_000, 300_000] }`          |
| 5 tries, then always 30 seconds                | `{ freeAttempts: 5, delaysMs: [30_000] }`                   |
| No free tries, a short wait growing to an hour | `{ freeAttempts: 0, delaysMs: [5_000, 60_000, 3_600_000] }` |
| The default                                    | omit the prop                                               |

Rules, checked when the provider mounts. It throws on a bad policy rather than guessing:
`freeAttempts` is a whole number ≥ 0; `delaysMs` has at least one entry, and every entry is > 0.

The counter resets **only** on a successful unlock. The library never deletes data. If your app wants to act after many failures (warn, sign out, wipe), that is the app's decision, made in `onWrongAttempt` 💭, not the library's.

### Auto-lock and holds ✅

```
 App leaves the foreground ──▶ note the time
 App comes back
   ├── not unlocked?             → nothing to do
   ├── any hold active?          → stay open      ("held")
   ├── away < graceMs (15 s)?    → stay open      ("within-grace")
   └── otherwise                 → lock           ("grace-elapsed")
```

The timer starts on `inactive` **or** `background`, because iOS sends `inactive` first.

**The platforms differ here** (walked on a real iPhone, iOS 26.3, and an Android emulator, December 2026):

| What the user does                    | iOS                                             | Android                                     |
| ------------------------------------- | ----------------------------------------------- | ------------------------------------------- |
| Opens a document picker               | stays `active` (shown inside the app) — no lock | goes to `background` — locks without a hold |
| Pulls down Control Center / the shade | `inactive` — **locks after 15 s**               | stays `active` — never locks                |
| Swipes home                           | locks after 15 s                                | locks after 15 s                            |

Wrap every picker, share sheet and camera in `useExternalActivity()` on **both** platforms: it is
required on Android and harmless on iOS, and you cannot know which behaviour a given system screen
will have.

### Attempt results ✅

Your verifier returns one of three results. This is how the library can count only real wrong tries.

| Result           | Meaning                                                                    | Counts as a wrong try?             |
| ---------------- | -------------------------------------------------------------------------- | ---------------------------------- |
| `'ok'`           | Secret correct                                                             | No. Resets the counter and unlocks |
| `'wrong-secret'` | The user typed the wrong thing                                             | **Yes**                            |
| `'unavailable'`  | Not the user's fault: a corrupt file, a hardware error, storage unreadable | **No**                             |

### How does the library know the secret is right? It doesn't ✅

**The library never sees, checks or stores the secret.** Your app checks it and tells the library the answer.

```
 user types 1 2 3 4 5 6
        │
        ▼
 your unlock screen ── attempt(verify) ──▶ library
                                             │ 1. locked out? → stop, verify is never called
                                             ▼
                                           verify()            ← your function, your rules
                                             │ returns 'ok' | 'wrong-secret' | 'unavailable'
                                             ▼
                                           library counts, waits, or unlocks
```

The library is a bouncer that doesn't know the password. It asks your app "is this right?" and keeps count of the "no" answers.

**Four ways to verify, one library:**

The PIN unlocks an encryption key (no stored PIN exists to compare against):

```tsx
attempt(async () => {
  const result = await unwrapDataKey(pin); // your key-derivation code
  if (result.ok) return 'ok';
  return result.reason === 'wrong-secret' ? 'wrong-secret' : 'unavailable';
});
```

A stored hash of the PIN:

```tsx
attempt(async () => {
  const saved = await SecureStore.getItemAsync('pin-hash');
  if (saved === null) return 'unavailable'; // storage problem, not the user's fault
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

Fingerprint or face, no PIN at all:

```tsx
attempt(async () => {
  const r = await LocalAuthentication.authenticateAsync();
  if (r.success) return 'ok';
  return r.error === 'user_cancel' ? 'unavailable' : 'wrong-secret';
});
```

**"Can't someone make `verify` return `'ok'`?"** No. `verify` is your app's code, shipped inside your app. The user controls only what they type.

| Who         | Controls                                         |
| ----------- | ------------------------------------------------ |
| The user    | What they type                                   |
| Your app    | How it is checked (`verify`)                     |
| The library | When checking is allowed, and what happens after |

**Why not check the PIN inside the library?** The library would have to store the PIN, it would work only for PINs, and it couldn't work with encryption where the PIN derives a key. Every competitor listed above stores the PIN itself; this is the main difference.

### Every timing you can configure

| Timing                                           | Prop                   | Default                                                  | Status |
| ------------------------------------------------ | ---------------------- | -------------------------------------------------------- | ------ |
| Wrong tries allowed before any wait              | `lockout.freeAttempts` | `4`                                                      | ✅     |
| Wait after each further wrong try (30 s, 1 min…) | `lockout.delaysMs`     | `[30 s, 1 min, 5 min, 15 min, 30 min]`; the last repeats | ✅     |
| Time away before the app auto-locks              | `graceMs`              | `15_000` (15 s)                                          | ✅     |
| Extra hold after a picker closes                 | none (fixed)           | `1_500` (1.5 s), Android timing fix                      | ✅     |

Examples:

```tsx
// Strict: 3 tries, then 5 min, then 1 hour every time; lock as soon as the user leaves
<LockProvider lockout={{ freeAttempts: 3, delaysMs: [300_000, 3_600_000] }} graceMs={0} … />

// Relaxed: 5 tries, then always 30 s; allow a minute away
<LockProvider lockout={{ freeAttempts: 5, delaysMs: [30_000] }} graceMs={60_000} … />
```

---

## API reference

### `<LockProvider>` ✅

Owns lock state. Place it above your navigator, once.

| Prop             | Type                             | Default               |                                                                          |
| ---------------- | -------------------------------- | --------------------- | ------------------------------------------------------------------------ |
| `isSetUp`        | `() => Promise<boolean>`         | required              | ✅ Called once on mount                                                  |
| `graceMs`        | `number`                         | `15_000`              | ✅ Time away before locking                                              |
| `logger`         | `{ log(message: string): void }` | none                  | ✅ Receives decisions with reasons. Never receives secrets               |
| `storage`        | `LockoutStorage`                 | expo-secure-store     | ✅ Where the wrong-try counter lives. Read once, on mount                |
| `lockout`        | `LockoutPolicy`                  | 4 free, 30 s → 30 min | ✅ Free tries, then the waits. See "Escalating lockout" above            |
| `onWrongAttempt` | `(failureCount: number) => void` | none                  | 💭 Lets the app react to repeated failures its own way                   |
| `onLock`         | `() => void`                     | none                  | ✅ Called when the app locks. **Close your database and drop keys here** |
| `onUnlock`       | `() => void`                     | none                  | ✅ Called after a successful unlock                                      |

### `<LockGate>` ✅

| Prop           | Type        |                                                |
| -------------- | ----------- | ---------------------------------------------- |
| `unlockScreen` | `ReactNode` | Your screen, rendered while `locked`           |
| `children`     | `ReactNode` | Your app, rendered while `setup` or `unlocked` |

### `useLock()` ✅

For anywhere in the app.

| Returns                    | Type                                              |                                                                                                                                                                   |
| -------------------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `status`                   | `'checking' \| 'setup' \| 'locked' \| 'unlocked'` |                                                                                                                                                                   |
| `markUnlocked()`           | `() => void`                                      | Call after setup completes. (The unlock screen uses `attempt` instead)                                                                                            |
| `lockNow()`                | `() => void`                                      | A "Lock now" button, or log out                                                                                                                                   |
| `suppressAutoLock(reason)` | `(reason: string) => () => void`                  | Start a hold; **always call** the returned release                                                                                                                |
| `resetToSetup()`           | `() => Promise<void>`                             | "Forgot it → erase everything". Delete your secret **first**, then call this: it clears the counter and returns to `setup`. Fires neither `onLock` nor `onUnlock` |

### `useUnlock()` ✅

For your unlock screen.

| Returns            | Type                                                                                          |                                                        |
| ------------------ | --------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `isLockedOut`      | `boolean`                                                                                     | Waiting out a lockout                                  |
| `remainingMs`      | `number`                                                                                      | Time left; updates every second while locked out       |
| `totalMs`          | `number`                                                                                      | Length of the current wait (for progress bars)         |
| `failureCount`     | `number`                                                                                      | Consecutive wrong tries                                |
| `lockedUntil`      | `number \| null`                                                                              | When the current wait ends (epoch ms)                  |
| `freeAttemptsLeft` | `number`                                                                                      | Tries left before the first wait                       |
| `attempt(verify)`  | `(verify: () => Promise<'ok' \| 'wrong-secret' \| 'unavailable'>) => Promise<AttemptOutcome>` | Runs your check, records the result, unlocks on `'ok'` |

`attempt` **refuses before calling `verify`** while locked out. That matters when verifying is expensive (key derivation) or rate-limited (a server).
`AttemptOutcome` is what `verify` returned, or one of two values that mean **`verify` was never called**:

| Outcome        | Meaning                                                                          |
| -------------- | -------------------------------------------------------------------------------- |
| `'locked-out'` | A wait is still running                                                          |
| `'busy'`       | Another attempt hasn't finished. Two at once would record two wrong tries as one |

If `verify` **throws**, `attempt` rejects with that error and records nothing. A throw is treated as a bug in your verifier, not as a wrong secret. Return `'unavailable'` yourself for failures that aren't the user's fault.

_(The interactive demo called this `reportAttempt(result)`. It changed to `attempt(verify)` so the lockout check can't be skipped by calling the verifier first.)_

### `useExternalActivity()` ✅

```ts
const withHold = useExternalActivity();
const result = await withHold('share sheet', () => Sharing.shareAsync(uri));
```

Holds auto-lock for the duration of the promise, plus a 1.5 s tail (`RELEASE_TAIL_MS`). Android can report "app is active" a moment before the picker's promise resolves.

### `useAutoLockSuppression(active, reason)` ✅

Declarative hold, e.g. while a form has unsaved input:

```ts
useAutoLockSuppression(form.isDirty, 'unsaved form');
```

### `LockoutStorage` ✅

```ts
interface LockoutStorage {
  read(): Promise<LockoutState | null>;
  write(state: LockoutState): Promise<void>;
  clear(): Promise<void>;
}
```

Must live **outside** anything the secret unlocks. A wrong secret can't open an encrypted store, so a counter inside it could never be incremented.
Ready-made:

| Adapter                          |                                                                                                                                                                        |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `secureStoreLockoutStorage(key)` | The default. Keystore-backed, stored as JSON. Throws at mount on a key secure-store would refuse. A corrupt saved value reads as "no state", never as a permanent lock |
| `memoryLockoutStorage()`         | Tests and demos only. Killing the app resets the count                                                                                                                 |

If `write` fails, the attempt still counts for this session and the failure goes to `logger`.

#### Bare React Native: bring your own storage

Without Expo, `secureStoreLockoutStorage` is unavailable — passing no `storage` throws at mount
rather than falling back to memory. **Do not ship `memoryLockoutStorage`**: killing the app would
hand out fresh attempts. An adapter over [`react-native-keychain`](https://github.com/oblador/react-native-keychain)
is a few lines:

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
five wrong tries, kill the app, relaunch — the next try is still `locked-out`. Not yet walked on iOS.

### Pure functions ✅

No React, no clock. `now` is always passed in, so you can test them and use them anywhere.

| Function                                                          |                                                                |
| ----------------------------------------------------------------- | -------------------------------------------------------------- |
| `evaluateLockout(state, now)`                                     | `{ isLockedOut, remainingMs }`                                 |
| `recordFailure(state, now, policy?)`                              | The next `LockoutState` after one wrong try                    |
| `lockoutDelayMs(failureCount, policy?)`                           | The wait for the Nth failure                                   |
| `shouldAutoLock(backgroundedAt, now, graceMs?)`                   | `boolean`                                                      |
| `decideOnResume({ status, backgroundedAt, now, holds, graceMs })` | `{ lock, reason }`                                             |
| `formatRemaining(ms)`                                             | `"30 seconds"`, `"4 minutes"` (English; translate in your app) |

Also `validateLockoutPolicy(policy)` (throws) and `lockTransition(from, to)` (`'lock' | 'unlock' | null`).

Constants: `DEFAULT_LOCKOUT_POLICY`, `DEFAULT_LOCKOUT_STORAGE_KEY` (`lock-gate.lockout`), `LOCKOUT_FREE_ATTEMPTS` (4), `LOCKOUT_SCHEDULE_MS`, `AUTO_LOCK_GRACE_MS` (15 000), `NO_LOCKOUT`, `RELEASE_TAIL_MS` (1 500).

---

## Security notes — read before relying on it

| Limit                                            | Detail                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **The gate is UI, not encryption**               | It stops the app rendering. It does not encrypt anything. Use `onLock` to close databases and drop keys                                                                                                                                                                                                                                                                            |
| **Clearing app data resets the counter**         | On Android, wiping app data removes the stored counter. The lockout is a speed bump against someone holding the phone, not a cryptographic limit                                                                                                                                                                                                                                   |
| **On iOS the counter survives deleting the app** | `secureStoreLockoutStorage` writes to the Keychain, which iOS keeps after the app is deleted. A reinstall starts on your unlock screen with the old count — and so do your own secrets if they are in the Keychain. Verified on an iPhone, iOS 26.3. To start fresh on reinstall, keep a flag in ordinary storage (which _is_ wiped) and call `storage.clear()` when it is missing |
| **Moving the clock forward skips a wait**        | Waits use wall-clock time. Moving the clock back only makes them longer                                                                                                                                                                                                                                                                                                            |
| **The app-switcher snapshot**                    | On Android the background event arrives after the snapshot is taken, so JS can't hide it. Use `FLAG_SECURE` or `expo-screen-capture`'s `enableAppSwitcherProtectionAsync()`                                                                                                                                                                                                        |
| **No secret handling**                           | The library never receives, stores or logs a secret. Your verifier does that                                                                                                                                                                                                                                                                                                       |

---

## Pair it with screenshot protection

This library locks the app. It does **not** block screenshots, screen recording or the app-switcher preview. That needs native code, and [`expo-screen-capture`](https://docs.expo.dev/versions/latest/sdk/screen-capture/) (maintained by the Expo team) already does it well. Keeping this library free of native code means no rebuild and nothing to break on a React Native upgrade.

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

Check the [expo-screen-capture docs](https://docs.expo.dev/versions/latest/sdk/screen-capture/) for platform differences in your SDK version.

---

## Roadmap

| Version | Adds                                                                                                                                                                                                                                                                                                        |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0.1 🔜  | ✅ `useUnlock` + `attempt`, `LockoutStorage` + adapters, `lockout` policy prop, `onLock`/`onUnlock`, `resetToSetup`, example app, walked on a real iPhone (iOS 26.3). 🔜 iOS 27: Expo 54's template crashes at launch when built with the iOS 27 SDK (no UIScene) — an app-template issue, not this library |
| 0.2 💭  | Optional biometric step (`expo-local-authentication`) reporting through the same `attempt`; `onWrongAttempt`                                                                                                                                                                                                |

## Example app ✅

`example/` is an Expo app with two deliberately different unlock screens — a 3×3 pattern and a
passphrase — sharing **one** wrong-attempt counter, to prove nothing here assumes a PIN pad. Its
home screen shows the live lock state, a file picker with and without a hold, and a log of
`onLock`, `onUnlock` and the library's own reasons (also printed to the console as
`[lock-gate-example] …`). "Reset demo" uses `resetToSetup()`.

```bash
cd example && npx expo run:android    # or: npx expo run:ios
```

The example runs the compiled `dist/` — the same files npm ships — not `src/`. While editing the
library, keep `npm run dev` running in the repo root; it rebuilds `dist/` on every save and Metro
reloads. `npm start` in `example/` builds once before starting.
