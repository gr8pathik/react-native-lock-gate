/**
 * Two unlock screens, one lock. Both tabs call the same attempt(), so a wrong
 * pattern and a wrong passphrase add to one counter — the library does not
 * know or care which screen the secret came from.
 */
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatRemaining, useUnlock, type Verify } from 'react-native-lock-gate';
import { MIN_DOTS, PatternPad } from './PatternPad';
import { verifyPassphrase, verifyPattern } from './secrets';
import { S } from './strings';

type Tab = 'pattern' | 'passphrase';

export function UnlockScreen() {
  const { isLockedOut, remainingMs, failureCount, freeAttemptsLeft, attempt } = useUnlock();
  const [tab, setTab] = useState<Tab>('pattern');
  const [passphrase, setPassphrase] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [patternError, setPatternError] = useState(false);

  // A wait replaces the last message; it must not reappear when the wait ends.
  useEffect(() => {
    if (isLockedOut) setMessage(null);
  }, [isLockedOut]);

  const run = async (verify: Verify, wrong: string) => {
    setMessage(null);
    try {
      const outcome = await attempt(verify);
      // 'ok' needs nothing: the gate swaps this screen for the app.
      if (outcome === 'wrong-secret') setMessage(wrong);
      if (outcome === 'unavailable') setMessage(S.unavailable);
      return outcome;
    } catch {
      // A throwing verify records nothing; say so rather than guess.
      setMessage(S.checkFailed);
      return null;
    }
  };

  const onPattern = async (dots: number[]) => {
    if (dots.length < MIN_DOTS) {
      setMessage(S.patternTooShort(MIN_DOTS));
      return;
    }
    const outcome = await run(() => verifyPattern(dots), S.wrongPattern);
    setPatternError(outcome === 'wrong-secret');
  };

  const onPassphrase = async () => {
    const outcome = await run(() => verifyPassphrase(passphrase), S.wrongPassphrase);
    if (outcome === 'wrong-secret') setPassphrase('');
  };

  return (
    <SafeAreaView style={styles.screen} testID="unlock-screen">
      <Text style={styles.title}>{S.unlockTitle}</Text>

      <View style={styles.tabs} accessibilityRole="tablist">
        {(['pattern', 'passphrase'] as const).map((t) => (
          <Pressable
            key={t}
            testID={`tab-${t}`}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t }}
            onPress={() => {
              setTab(t);
              setMessage(null);
            }}
            style={[styles.tab, tab === t && styles.tabOn]}
          >
            <Text style={[styles.tabText, tab === t && styles.tabTextOn]}>
              {t === 'pattern' ? S.tabPattern : S.tabPassphrase}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.status}>
        {isLockedOut ? (
          <Text style={styles.lockout} testID="lockout-message">
            {S.lockedOut(formatRemaining(remainingMs))}
          </Text>
        ) : (
          <>
            {message && (
              <Text style={styles.error} testID="unlock-message">
                {message}
              </Text>
            )}
            {failureCount > 0 && (
              <Text style={styles.hint} testID="free-left">
                {S.freeLeft(freeAttemptsLeft)}
              </Text>
            )}
          </>
        )}
        <Text style={styles.counter} testID="shared-counter">
          {S.sharedCounter(failureCount)}
        </Text>
      </View>

      {tab === 'pattern' ? (
        <PatternPad
          onComplete={onPattern}
          onStart={() => setPatternError(false)}
          disabled={isLockedOut}
          error={patternError}
        />
      ) : (
        <View style={styles.form}>
          <TextInput
            testID="passphrase-input"
            value={passphrase}
            onChangeText={setPassphrase}
            onSubmitEditing={onPassphrase}
            editable={!isLockedOut}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={S.setupPassphrase}
            style={styles.input}
          />
          <Pressable
            testID="passphrase-unlock"
            onPress={onPassphrase}
            disabled={isLockedOut || passphrase.length === 0}
            style={[styles.button, (isLockedOut || passphrase.length === 0) && styles.buttonOff]}
          >
            <Text style={styles.buttonText}>{S.unlockButton}</Text>
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FAF8FD', padding: 24, gap: 20 },
  title: { fontSize: 28, fontWeight: '600', color: '#1C1B1F', textAlign: 'center', marginTop: 24 },
  tabs: { flexDirection: 'row', backgroundColor: '#ECE6F3', borderRadius: 12, padding: 4 },
  tab: { flex: 1, minHeight: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: '#FFFFFF' },
  tabText: { fontSize: 16, color: '#4A4458' },
  tabTextOn: { color: '#1C1B1F', fontWeight: '600' },
  status: { minHeight: 72, alignItems: 'center', justifyContent: 'center', gap: 4 },
  lockout: { fontSize: 16, color: '#C62828', textAlign: 'center' },
  error: { fontSize: 16, color: '#C62828', textAlign: 'center' },
  hint: { fontSize: 14, color: '#4A4458', textAlign: 'center' },
  counter: { fontSize: 13, color: '#6B6478', textAlign: 'center' },
  form: { gap: 12 },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: '#B0A8C0',
    borderRadius: 12,
    paddingHorizontal: 16,
    fontSize: 18,
    backgroundColor: '#FFFFFF',
    color: '#1C1B1F',
  },
  button: {
    minHeight: 52,
    borderRadius: 12,
    backgroundColor: '#5E35B1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonOff: { opacity: 0.4 },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
});
