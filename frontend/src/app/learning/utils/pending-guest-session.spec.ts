import { createTestSession } from '../../../testing/create-test-session';
import {
  appendPendingGuestSession,
  claimPendingGuestSession,
  clearPendingGuestSessions,
  getPendingGuestSessions,
  removePendingGuestSession,
  PENDING_GUEST_SESSIONS_KEY,
} from './pending-guest-session';

describe('pending guest session storage', () => {
  const session = createTestSession({
    completedAt: '2026-11-09T12:00:00.000Z',
  });

  afterEach(() => {
    clearPendingGuestSessions();
  });

  it('retains multiple sessions without duplicate IDs and can clear the collection', () => {
    const anotherSession = createTestSession({ completedAt: session.completedAt });

    expect(appendPendingGuestSession(session)).toBe(true);
    expect(appendPendingGuestSession(anotherSession)).toBe(true);
    expect(appendPendingGuestSession(session)).toBe(true);
    expect(getPendingGuestSessions()).toEqual([session, anotherSession]);

    expect(clearPendingGuestSessions()).toBe(true);
    expect(getPendingGuestSessions()).toEqual([]);
  });

  it('rejects incomplete sessions and safely handles malformed stored JSON', () => {
    const incomplete = { ...session, answers: session.answers.slice(0, 9) };
    expect(appendPendingGuestSession(incomplete)).toBe(false);
    expect(getPendingGuestSessions()).toEqual([]);

    sessionStorage.setItem(PENDING_GUEST_SESSIONS_KEY, '{broken');
    expect(getPendingGuestSessions()).toEqual([]);
  });

  it('removes only the specified session and preserves other pending sessions', () => {
    const anotherSession = createTestSession({ completedAt: session.completedAt });
    appendPendingGuestSession(session);
    appendPendingGuestSession(anotherSession);

    expect(removePendingGuestSession(session.id)).toBe(true);
    expect(getPendingGuestSessions()).toEqual([anotherSession]);
  });

  it('protects session ownership and excludes ownership metadata from API session data', () => {
    expect(appendPendingGuestSession(session, '')).toBe(false);
    appendPendingGuestSession(session);
    expect(claimPendingGuestSession(session.id, '')).toBe(false);
    expect(claimPendingGuestSession(session.id, 'auth0|first')).toBe(true);
    expect(claimPendingGuestSession(session.id, 'auth0|first')).toBe(true);
    expect(claimPendingGuestSession(session.id, 'auth0|other')).toBe(false);

    const anotherSession = createTestSession({ completedAt: session.completedAt });
    appendPendingGuestSession(anotherSession, 'auth0|first');
    expect(claimPendingGuestSession(anotherSession.id, 'auth0|other')).toBe(false);
    expect(getPendingGuestSessions()).toEqual([session, anotherSession]);

    removePendingGuestSession(anotherSession.id);
    expect(claimPendingGuestSession(session.id, 'auth0|other')).toBe(false);
    expect(getPendingGuestSessions()).toEqual([session]);
  });
});
