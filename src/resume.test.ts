import { AUTO_LOCK_GRACE_MS } from './lockout';
import { decideOnResume, lockTransition, ResumeInput } from './resume';

const T = 1_000_000;

const base: ResumeInput = {
  status: 'unlocked',
  backgroundedAt: T,
  now: T + AUTO_LOCK_GRACE_MS,
  holds: [],
  graceMs: AUTO_LOCK_GRACE_MS,
};

describe('decideOnResume', () => {
  it('locks once the grace period has fully elapsed', () => {
    expect(decideOnResume(base)).toEqual({ lock: true, reason: 'grace-elapsed' });
  });

  it('stays open one millisecond inside the grace period', () => {
    expect(decideOnResume({ ...base, now: T + AUTO_LOCK_GRACE_MS - 1 })).toEqual({
      lock: false,
      reason: 'within-grace',
    });
  });

  it('stays open while the app itself holds the lock off, however long away', () => {
    expect(decideOnResume({ ...base, now: T + 60 * 60_000, holds: ['file picker'] })).toEqual({
      lock: false,
      reason: 'held',
    });
  });

  it.each(['checking', 'setup', 'locked'] as const)(
    'does nothing when the status is %s',
    (status) => {
      expect(decideOnResume({ ...base, status })).toEqual({ lock: false, reason: 'not-unlocked' });
    },
  );

  it('does not lock if the app never recorded leaving', () => {
    expect(decideOnResume({ ...base, backgroundedAt: null })).toEqual({
      lock: false,
      reason: 'within-grace',
    });
  });
});

describe('lockTransition — which callback a status change fires', () => {
  it.each([
    ['unlocked', 'locked', 'lock'],
    ['locked', 'unlocked', 'unlock'],
    ['setup', 'unlocked', 'unlock'],
    ['checking', 'locked', null],
    ['checking', 'setup', null],
    ['locked', 'locked', null],
    ['unlocked', 'unlocked', null],
  ] as const)('%s → %s fires %p', (from, to, expected) => {
    expect(lockTransition(from, to)).toBe(expected);
  });
});
