/**
 * The whole integration: LockProvider and LockGate above the router, so no
 * route can paint while locked. Everything below is the demo's own code.
 */
import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LockGate, LockProvider } from 'react-native-lock-gate';
import { logEvent } from '../src/events';
import { isSetUp, lockoutStorage } from '../src/secrets';
import { S } from '../src/strings';
import { UnlockScreen } from '../src/UnlockScreen';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <LockProvider
        isSetUp={isSetUp}
        storage={lockoutStorage}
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
