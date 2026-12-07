import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import {
  AUTO_LOCK_GRACE_MS,
  formatRemaining,
  useExternalActivity,
  useLock,
  useUnlock,
} from 'react-native-lock-gate';
import { clearEvents, clock, logEvent, useEvents } from '../src/events';
import { resetSecrets } from '../src/secrets';
import { SetupScreen } from '../src/SetupScreen';
import { S } from '../src/strings';
import { styles as base } from '../src/UnlockScreen';

const GRACE = formatRemaining(AUTO_LOCK_GRACE_MS);

export default function Home() {
  const { status, lockNow, resetToSetup } = useLock();

  if (status === 'setup') return <SetupScreen />;

  const reset = async () => {
    // Erase the secret first, then tell the lock to start over.
    await resetSecrets();
    clearEvents();
    await resetToSetup();
  };

  return (
    <SafeAreaView style={[base.screen, { padding: 0 }]} testID="home-screen">
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={base.title}>{S.homeTitle}</Text>
        <Text style={base.hint}>{S.homeBody}</Text>
        <LockPanel />
        <PickerHold />
        <EventLog />
        <View style={base.form}>
          <Pressable testID="lock-now" onPress={lockNow} style={base.button}>
            <Text style={base.buttonText}>{S.lockNow}</Text>
          </Pressable>
          <Pressable testID="reset-demo" onPress={reset} style={[base.button, styles.secondary]}>
            <Text style={base.buttonText}>{S.resetDemo}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function LockPanel() {
  const { status, lockoutPolicy } = useLock();
  const { failureCount, freeAttemptsLeft } = useUnlock();
  const waits = lockoutPolicy.delaysMs.map(formatRemaining).join(' · ');

  return (
    <View style={styles.card} testID="lock-panel">
      <Text style={styles.cardTitle}>{S.panelTitle}</Text>
      <Row label={S.panelStatus} value={status} id="panel-status" />
      <Row label={S.panelWrong} value={String(failureCount)} id="panel-wrong" />
      <Row label={S.panelFreeLeft} value={String(freeAttemptsLeft)} id="panel-free" />
      <Row
        label={S.panelPolicy}
        value={S.panelPolicyValue(lockoutPolicy.freeAttempts, waits)}
        id="panel-policy"
      />
      <Row label={S.panelGrace} value={S.panelGraceValue(GRACE)} id="panel-grace" />
    </View>
  );
}

function Row({ label, value, id }: { label: string; value: string; id: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value} testID={id}>
        {value}
      </Text>
    </View>
  );
}

function PickerHold() {
  const withHold = useExternalActivity();

  const pick = async (hold: boolean) => {
    logEvent('picker', S.pickerOpened(hold));
    const open = () => DocumentPicker.getDocumentAsync({ copyToCacheDirectory: false });
    const result = hold ? await withHold('file picker', open) : await open();
    // Only whether something was picked: a file's name is the user's data.
    logEvent('picker', S.pickerClosed(!result.canceled));
  };

  return (
    <View style={styles.card} testID="picker-card">
      <Text style={styles.cardTitle}>{S.pickerTitle}</Text>
      <Text style={base.hint}>{S.pickerBody(GRACE)}</Text>
      <Pressable testID="pick-with-hold" onPress={() => pick(true)} style={base.button}>
        <Text style={base.buttonText}>{S.pickerWithHold}</Text>
      </Pressable>
      <Pressable
        testID="pick-no-hold"
        onPress={() => pick(false)}
        style={[base.button, styles.secondary]}
      >
        <Text style={base.buttonText}>{S.pickerNoHold}</Text>
      </Pressable>
    </View>
  );
}

function EventLog() {
  const events = useEvents();
  return (
    <View style={styles.card} testID="event-log">
      <Text style={styles.cardTitle}>{S.eventsTitle}</Text>
      {events.length === 0 ? (
        <Text style={base.hint}>{S.eventsEmpty}</Text>
      ) : (
        events.map((e) => (
          <Text key={e.id} style={[styles.event, KIND[e.kind]]} testID={`event-${e.kind}`}>
            {clock(e.at)} {e.text}
          </Text>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 24, gap: 20 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, gap: 10 },
  cardTitle: { fontSize: 18, fontWeight: '600', color: '#1C1B1F' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  label: { fontSize: 14, color: '#4A4458' },
  value: { fontSize: 14, color: '#1C1B1F', flexShrink: 1, textAlign: 'right' },
  secondary: { backgroundColor: '#6B6478' },
  event: { fontSize: 13, fontFamily: 'monospace', color: '#4A4458' },
});

const KIND = StyleSheet.create({
  lock: { color: '#C62828' },
  unlock: { color: '#2E7D32' },
  library: { color: '#6B6478' },
  picker: { color: '#5E35B1' },
});
