/**
 * LockProvider — the app's lock state, owned above navigation.
 *
 * Locking by navigating to a login route produces three defects that are all
 * the same defect:
 *
 *   - the previous screen paints for a frame on resume before the lock lands
 *   - the unlock screen flashes after a correct secret, between "unlocking"
 *     and the app, because the route change and the state change are separate
 *   - lock decisions depend on the current path, and route groups can make an
 *     unlocked screen and a pre-auth screen report the same path
 *
 * All three come from lock state being resolved *inside* the routed tree. Here
 * it is resolved above it: a value flips and LockGate renders different
 * children. Nothing navigates.
 *
 * Headless: this owns no UI. The unlock screen is the app's own, passed to
 * LockGate.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { AUTO_LOCK_GRACE_MS } from './lockout';
import { decideOnResume, LockStatus } from './resume';

export interface LockLogger {
  log(message: string): void;
}

export interface LockProviderProps {
  /** Whether a secret has been set up. `false` renders children for onboarding. */
  isSetUp: () => Promise<boolean>;
  /** Time away before the app locks. Defaults to AUTO_LOCK_GRACE_MS. */
  graceMs?: number;
  /** Receives lock decisions. Messages carry reasons, never user data. */
  logger?: LockLogger;
  children: React.ReactNode;
}

export interface LockContextValue {
  status: LockStatus;
  /** Called by the unlock screen and by setup completion. */
  markUnlocked: () => void;
  /** Force the lock immediately, e.g. from a Log Out action. */
  lockNow: () => void;
  /**
   * Hold auto-lock open while something the app itself started is in
   * progress. Returns the release function; always call it.
   */
  suppressAutoLock: (reason: string) => () => void;
}

const LockContext = createContext<LockContextValue | null>(null);

export const LockProvider: React.FC<LockProviderProps> = ({
  isSetUp,
  graceMs = AUTO_LOCK_GRACE_MS,
  logger,
  children,
}) => {
  const [status, setStatus] = useState<LockStatus>('checking');

  const appState = useRef<AppStateStatus>(AppState.currentState);
  const backgroundedAt = useRef<number | null>(null);
  const statusRef = useRef<LockStatus>(status);
  statusRef.current = status;

  // Read through refs so the AppState listener is subscribed once and never
  // re-subscribed when a caller passes a new function or object.
  const loggerRef = useRef(logger);
  loggerRef.current = logger;
  const graceRef = useRef(graceMs);
  graceRef.current = graceMs;

  /**
   * Active suppressions, by reason. A counter rather than a boolean so two
   * overlapping holds — a picker open while a form has unsaved input — cannot
   * cancel each other when the first one releases.
   */
  const suppressions = useRef<Map<number, string>>(new Map());
  const nextSuppressionId = useRef(0);

  const suppressAutoLock = useCallback((reason: string) => {
    const id = nextSuppressionId.current++;
    suppressions.current.set(id, reason);
    loggerRef.current?.log(`Auto-lock suppressed: ${reason} (${suppressions.current.size} active)`);

    return () => {
      suppressions.current.delete(id);
      loggerRef.current?.log(`Auto-lock released: ${reason} (${suppressions.current.size} active)`);
    };
  }, []);

  // Once, on mount. Depending on `isSetUp` would re-run this whenever a caller
  // passed a new inline function — and setting 'locked' again re-locks an app
  // the user has just unlocked.
  const isSetUpRef = useRef(isSetUp);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const setUp = await isSetUpRef.current();
      if (cancelled) return;
      setStatus(setUp ? 'locked' : 'setup');
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const markUnlocked = useCallback(() => setStatus('unlocked'), []);

  const lockNow = useCallback(() => {
    setStatus((prev) => (prev === 'unlocked' ? 'locked' : prev));
  }, []);

  useEffect(() => {
    const onChange = (next: AppStateStatus) => {
      const previous = appState.current;
      appState.current = next;

      // Android emits 'background' on an app switch; iOS 'inactive' first.
      if (previous === 'active' && next.match(/inactive|background/)) {
        backgroundedAt.current = Date.now();
        return;
      }

      if (!previous.match(/inactive|background/) || next !== 'active') return;

      const since = backgroundedAt.current;
      backgroundedAt.current = null;
      const now = Date.now();
      const holds = Array.from(suppressions.current.values());

      const decision = decideOnResume({
        status: statusRef.current,
        backgroundedAt: since,
        now,
        holds,
        graceMs: graceRef.current,
      });

      const elapsed = since === null ? null : now - since;
      loggerRef.current?.log(
        `Resumed: elapsed=${elapsed}ms status=${statusRef.current} holds=[${holds.join(', ')}] → ${decision.reason}`,
      );

      if (decision.lock) setStatus('locked');
    };

    const subscription = AppState.addEventListener('change', onChange);
    return () => subscription.remove();
  }, []);

  const value = useMemo(
    () => ({ status, markUnlocked, lockNow, suppressAutoLock }),
    [status, markUnlocked, lockNow, suppressAutoLock],
  );

  return <LockContext.Provider value={value}>{children}</LockContext.Provider>;
};

export const useLock = (): LockContextValue => {
  const ctx = useContext(LockContext);
  if (!ctx) throw new Error('useLock must be used inside LockProvider');
  return ctx;
};

/**
 * Hold auto-lock open for as long as `active` is true.
 *
 * The declarative half of the one suppression mechanism — for forms that hold
 * unsaved input. Imperative callers (pickers, share sheets) use
 * suppressAutoLock or useExternalActivity. All feed the same counter.
 */
export const useAutoLockSuppression = (active: boolean, reason: string): void => {
  const { suppressAutoLock } = useLock();

  useEffect(() => {
    if (!active) return;
    return suppressAutoLock(reason);
  }, [active, reason, suppressAutoLock]);
};
