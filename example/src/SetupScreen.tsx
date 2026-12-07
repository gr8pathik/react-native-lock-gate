/**
 * First run: status is 'setup', so the gate shows the app, and the app shows
 * this. When the secrets are saved, markUnlocked() moves the lock to
 * 'unlocked' — the only way out of 'setup'.
 */
import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLock } from 'react-native-lock-gate';
import { MIN_DOTS, PatternPad } from './PatternPad';
import { saveSecrets } from './secrets';
import { S } from './strings';
import { styles } from './UnlockScreen';

type Step =
  | { kind: 'draw' }
  | { kind: 'confirm'; first: number[] }
  | { kind: 'passphrase'; pattern: number[] };

export function SetupScreen() {
  const { markUnlocked } = useLock();
  const [step, setStep] = useState<Step>({ kind: 'draw' });
  const [message, setMessage] = useState<string | null>(null);
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const [saving, setSaving] = useState(false);

  const onPattern = (dots: number[]) => {
    if (dots.length < MIN_DOTS) return setMessage(S.patternTooShort(MIN_DOTS));
    if (step.kind === 'draw') {
      setMessage(null);
      return setStep({ kind: 'confirm', first: dots });
    }
    if (step.kind === 'confirm') {
      if (dots.join('-') !== step.first.join('-')) {
        setMessage(S.setupPatternMismatch);
        return setStep({ kind: 'draw' });
      }
      setMessage(null);
      setStep({ kind: 'passphrase', pattern: dots });
    }
  };

  const finish = async () => {
    if (step.kind !== 'passphrase') return;
    if (pass.length < 4) return setMessage(S.setupPassphraseTooShort);
    if (pass !== again) return setMessage(S.setupPassphraseMismatch);
    setSaving(true);
    await saveSecrets(step.pattern, pass);
    markUnlocked();
  };

  return (
    <SafeAreaView style={styles.screen} testID="setup-screen">
      <Text style={styles.title}>
        {step.kind === 'draw'
          ? S.setupPatternTitle
          : step.kind === 'confirm'
            ? S.setupPatternConfirm
            : S.setupPassphraseTitle}
      </Text>
      <View style={styles.status}>
        {message && (
          <Text style={styles.error} testID="setup-message">
            {message}
          </Text>
        )}
        {step.kind === 'passphrase' && <Text style={styles.hint}>{S.setupPassphraseHint}</Text>}
      </View>

      {step.kind === 'passphrase' ? (
        <View style={styles.form}>
          <TextInput
            testID="setup-passphrase"
            value={pass}
            onChangeText={setPass}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={S.setupPassphrase}
            style={styles.input}
          />
          <TextInput
            testID="setup-passphrase-again"
            value={again}
            onChangeText={setAgain}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={S.setupPassphraseAgain}
            style={styles.input}
          />
          <Pressable
            testID="setup-finish"
            onPress={finish}
            disabled={saving}
            style={[styles.button, saving && styles.buttonOff]}
          >
            <Text style={styles.buttonText}>{S.setupDone}</Text>
          </Pressable>
        </View>
      ) : (
        <PatternPad key={step.kind} onComplete={onPattern} />
      )}
    </SafeAreaView>
  );
}
