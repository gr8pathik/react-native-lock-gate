/**
 * The whole integration: LockProvider and LockGate above the router, so no
 * route can paint while locked. Everything below is the demo's own code.
 */
import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LockGate, LockProvider } from 'react-native-lock-gate';
import { logEvent } from '../src/events';
import { isSetUp } from '../src/secrets';
import { S } from '../src/strings';
import { UnlockScreen } from '../src/UnlockScreen';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <LockProvider
        isSetUp={isSetUp}
        // No `storage`: the library's default, a file deleted with the app.
        onLock={() => logEvent('lock', S.eventLock)}
        onUnlock={() => logEvent('unlock', S.eventUnlock)}
        // The library's own reasons for each decision. They never carry user data.
        logger={{ log: (m) => logEvent('library', m) }}
      >
        <LockGate unlockScreen={<UnlockScreen />}>
          <Stack screenOptions={{ headerShown: false }} />
        </LockGate>
      </LockProvider>
    </SafeAreaProvider>
  );
}
