/** Every word the demo shows, in one place. */
export const S = {
  appName: 'react-native-lock-gate example',

  setupPatternTitle: 'Draw an unlock pattern',
  setupPatternConfirm: 'Draw it again to confirm',
  setupPatternMismatch: "Those didn't match. Draw a new pattern.",
  setupPassphraseTitle: 'Choose a passphrase',
  setupPassphraseHint: 'You can unlock with either the pattern or this passphrase.',
  setupPassphrase: 'Passphrase',
  setupPassphraseAgain: 'Type it again',
  setupPassphraseTooShort: 'Use at least 4 characters.',
  setupPassphraseMismatch: "The two passphrases don't match.",
  setupDone: 'Finish setup',

  patternTooShort: (min: number) => `Connect at least ${min} dots.`,

  unlockTitle: 'Unlock',
  tabPattern: 'Pattern',
  tabPassphrase: 'Passphrase',
  unlockButton: 'Unlock',
  wrongPattern: 'Wrong pattern.',
  wrongPassphrase: 'Wrong passphrase.',
  unavailable: "Couldn't check right now. This try was not counted.",
  checkFailed: 'Something went wrong while checking. This try was not counted.',
  lockedOut: (wait: string) => `Too many wrong tries. Try again in ${wait}.`,
  freeLeft: (n: number) =>
    n === 0
      ? 'The next wrong try starts a wait.'
      : `${n} more wrong ${n === 1 ? 'try' : 'tries'} before a wait.`,
  sharedCounter: (n: number) => `Wrong tries so far: ${n} (shared by both tabs)`,

  panelTitle: 'Lock state',
  panelStatus: 'Status',
  panelWrong: 'Wrong tries',
  panelFreeLeft: 'Free tries left',
  panelPolicy: 'Policy',
  panelPolicyValue: (free: number, waits: string) => `${free} free tries, then ${waits}`,
  panelGrace: 'Locks after',
  panelGraceValue: (wait: string) => `${wait} in the background`,

  pickerTitle: 'Picker hold',
  pickerBody: (wait: string) =>
    `Open the file picker and stay there longer than ${wait}. With a hold the app stays unlocked when you come back; without one it locks.`,
  pickerWithHold: 'Pick a file — with hold',
  pickerNoHold: 'Pick a file — no hold',
  pickerOpened: (hold: boolean) => `File picker opened ${hold ? 'with' : 'without'} a hold`,
  pickerClosed: (picked: boolean) =>
    picked ? 'File picker closed: a file was picked' : 'File picker closed: cancelled',

  eventsTitle: 'Events',
  eventsEmpty: 'Lock, unlock or leave the app to see events here.',
  eventLock: 'onLock — a real app would close its database here',
  eventUnlock: 'onUnlock',

  homeTitle: 'Unlocked',
  homeBody: 'The app content is mounted only while unlocked.',
  lockNow: 'Lock now',
  resetDemo: 'Reset demo',
};
