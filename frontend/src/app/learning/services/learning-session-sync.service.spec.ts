import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '@auth0/auth0-angular';
import { BehaviorSubject } from 'rxjs';

import { createTestSession } from '../../../testing/create-test-session';
import type { ElementaryUser } from '../../core/api/user.model';
import { apiBaseUrl } from '../../core/auth/auth.config';
import type { CompletedLearningSession } from '../models/learning-session.model';
import { clearPendingGuestSessions, getPendingGuestSessions } from '../utils/pending-guest-session';
import { LearningSessionSyncService } from './learning-session-sync.service';

describe('LearningSessionSyncService', () => {
  const url = `${apiBaseUrl}/api/learning-sessions`;
  const meUrl = `${apiBaseUrl}/api/me`;
  const user: ElementaryUser = {
    id: crypto.randomUUID(),
    username: null,
    name: null,
    email: null,
    created_at: '2026-01-01T12:00:00Z',
  };
  const first = createTestSession();
  const second = createTestSession();
  const third = createTestSession();
  let authenticated: BehaviorSubject<boolean>;
  let identity: BehaviorSubject<{ sub: string } | null>;
  let sync: LearningSessionSyncService;
  let http: HttpTestingController;

  function finishUpload(session: CompletedLearningSession): void {
    const upload = http.expectOne({ method: 'POST', url });
    expect(upload.request.body).toEqual(session);
    upload.flush(session);
  }

  beforeEach(() => {
    vi.useFakeTimers();
    clearPendingGuestSessions();
    authenticated = new BehaviorSubject(false);
    identity = new BehaviorSubject<{ sub: string } | null>({ sub: 'auth0|first' });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { isAuthenticated$: authenticated, user$: identity } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    sync = TestBed.inject(LearningSessionSyncService);
  });

  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
    vi.useRealTimers();
    clearPendingGuestSessions();
  });

  it('uploads sequentially without duplicate scheduling and removes only successful uploads', () => {
    sync.retainSession(first);
    sync.retainSession(second);
    authenticated.next(true);
    http.expectOne(meUrl).flush(user);
    const upload = http.expectOne({ method: 'POST', url });
    expect(upload.request.body).toEqual(first);
    expect(getPendingGuestSessions()).toEqual([first, second]);

    authenticated.next(true);
    identity.next({ sub: 'auth0|first' });
    sync.retainSession(first);
    sync.retainSession(third);
    http.expectNone(meUrl);
    http.expectNone(url);
    expect(upload.cancelled).toBe(false);

    upload.flush(first);
    expect(getPendingGuestSessions()).toEqual([second, third]);
    finishUpload(second);
    finishUpload(third);
    expect(getPendingGuestSessions()).toEqual([]);
    http.expectNone(url);
  });

  it('retains failed uploads, continues the queue, and retries pending sessions on a later trigger', () => {
    sync.retainSession(first);
    sync.retainSession(second);
    authenticated.next(true);
    http.expectOne(meUrl).flush(user);
    http.expectOne(url).flush({}, { status: 503, statusText: 'Unavailable' });
    finishUpload(second);
    expect(getPendingGuestSessions()).toEqual([first]);
    http.expectNone(url);

    sync.retainSession(third);
    finishUpload(first);
    finishUpload(third);
    expect(getPendingGuestSessions()).toEqual([]);
    http.expectNone(url);
  });

  it('waits for authentication, a resolved identity, and a successful backend connection', () => {
    sync.retainSession(first);
    http.expectNone(meUrl);
    http.expectNone(url);

    identity.next(null);
    authenticated.next(true);
    expect(sync.retainSession(second)).toBe(false);
    expect(sync.apiStatus()).toBe('loading');
    http.expectNone(meUrl);
    http.expectNone(url);

    identity.next({ sub: 'auth0|first' });
    const connection = http.expectOne({ method: 'GET', url: meUrl });
    expect(sync.retainSession(second)).toBe(true);
    http.expectNone(url);
    connection.flush(user);
    expect(sync.apiStatus()).toBe('ready');
    finishUpload(first);
    finishUpload(second);
  });

  it('cancels the previous account queue and preserves ownership across account changes and profile gaps', () => {
    authenticated.next(true);
    http.expectOne(meUrl).flush(user);
    sync.retainSession(first);
    sync.retainSession(second);
    const interrupted = http.expectOne(url);

    identity.next({ sub: 'auth0|other' });
    expect(interrupted.cancelled).toBe(true);
    http.expectOne(meUrl).flush(user);
    http.expectNone(url);
    expect(getPendingGuestSessions()).toEqual([first, second]);

    identity.next(null);
    expect(sync.retainSession(third)).toBe(true);

    identity.next({ sub: 'auth0|first' });
    http.expectOne(meUrl).flush(user);
    finishUpload(first);
    finishUpload(second);
    http.expectNone(url);
    expect(getPendingGuestSessions()).toEqual([third]);

    identity.next({ sub: 'auth0|other' });
    http.expectOne(meUrl).flush(user);
    finishUpload(third);
    expect(getPendingGuestSessions()).toEqual([]);
  });

  it('recovers from HTTP 503 but stops retrying after four failed connection attempts', () => {
    sync.retainSession(first);
    authenticated.next(true);
    http.expectOne(meUrl).flush({}, { status: 503, statusText: 'Unavailable' });
    expect(sync.apiStatus()).toBe('loading');
    expect(getPendingGuestSessions()).toEqual([first]);
    http.expectNone(url);

    vi.advanceTimersByTime(8_000);
    http.expectOne(meUrl).flush(user);
    expect(sync.apiStatus()).toBe('ready');
    finishUpload(first);

    authenticated.next(false);
    sync.retainSession(second);
    authenticated.next(true);
    for (let attempt = 0; attempt < 4; attempt++) {
      http.expectOne(meUrl).flush({}, { status: 503, statusText: 'Unavailable' });
      vi.advanceTimersByTime(8_000);
    }
    expect(sync.apiStatus()).toBe('error');
    vi.advanceTimersByTime(60_000);
    http.expectNone(meUrl);
    http.expectNone(url);
    expect(getPendingGuestSessions()).toEqual([second]);
  });

  it('does not retry authentication failures or upload pending sessions', () => {
    sync.retainSession(first);
    authenticated.next(true);
    http.expectOne(meUrl).flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(sync.apiStatus()).toBe('error');
    vi.advanceTimersByTime(60_000);
    http.expectNone(meUrl);
    http.expectNone(url);
    expect(getPendingGuestSessions()).toEqual([first]);
  });

  it('cancels uploads and scheduled retries on logout and retains sessions for the next sign-in', () => {
    sync.retainSession(first);
    sync.retainSession(second);
    authenticated.next(true);
    http.expectOne(meUrl).flush(user);
    const interrupted = http.expectOne(url);

    authenticated.next(false);
    expect(interrupted.cancelled).toBe(true);
    expect(sync.apiStatus()).toBe('idle');
    expect(getPendingGuestSessions()).toEqual([first, second]);
    http.expectNone(url);

    authenticated.next(true);
    http.expectOne(meUrl).flush({}, { status: 503, statusText: 'Unavailable' });
    authenticated.next(false);
    vi.advanceTimersByTime(60_000);
    http.expectNone(meUrl);
    http.expectNone(url);
    expect(getPendingGuestSessions()).toEqual([first, second]);

    authenticated.next(true);
    http.expectOne(meUrl).flush(user);
    finishUpload(first);
    finishUpload(second);
    expect(getPendingGuestSessions()).toEqual([]);
  });
});
