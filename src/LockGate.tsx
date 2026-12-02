/**
 * LockGate — renders the app, or the app's unlock screen, never both.
 *
 * Place it above every route. While locked the app content is NOT MOUNTED:
 * not rendered behind an overlay, not hidden with opacity. Paint order is not
 * load-bearing for a security property, and component state holding private
 * data is discarded when the gate closes.
 */
import React from 'react';
import { useLock } from './LockProvider';

export interface LockGateProps {
  /** The app's own unlock screen. The gate never draws one. */
  unlockScreen: React.ReactNode;
  children: React.ReactNode;
}

export const LockGate: React.FC<LockGateProps> = ({ unlockScreen, children }) => {
  const { status } = useLock();

  // Reading persisted setup state. Mounting children here would let the app
  // paint for a frame before we know whether it should be locked — which is
  // exactly the leak this gate exists to close.
  if (status === 'checking') return null;

  if (status === 'locked') return <>{unlockScreen}</>;

  // 'setup' and 'unlocked' both render the app. During setup there is no
  // secret yet, so there is nothing to lock.
  return <>{children}</>;
};
