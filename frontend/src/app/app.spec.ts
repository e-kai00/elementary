import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from '@auth0/auth0-angular';
import { HttpErrorResponse } from '@angular/common/http';
import { MAT_DIALOG_DEFAULT_OPTIONS, MatDialog } from '@angular/material/dialog';
import { BehaviorSubject, firstValueFrom, of, Subject } from 'rxjs';

import { App } from './app';
import { LearningSessionSyncService } from './learning/services/learning-session-sync.service';
import { UserApiService } from './core/api/user-api.service';
import { createTestSession } from '../testing/create-test-session';
import {
  appendPendingGuestSession,
  clearPendingGuestSessions,
  getPendingGuestSessions,
} from './learning/utils/pending-guest-session';

describe('App authentication actions', () => {
  const auth = {
    isLoading$: of(false),
    isAuthenticated$: new BehaviorSubject(false),
    user$: new BehaviorSubject<{ sub: string; email: string } | undefined>({
      sub: 'auth0|learner',
      email: 'learner@example.com',
    }),
    error$: of(null),
    loginWithRedirect: vi.fn(() => of(void 0)),
    logout: vi.fn(() => of(void 0)),
  };
  let app: App;
  let fixture: ComponentFixture<App>;
  let deletion: Subject<void>;
  const userApi = { deleteMe: vi.fn() };
  const sync = { apiStatus: signal('idle').asReadonly(), setSyncPaused: vi.fn() };

  beforeEach(() => {
    auth.isAuthenticated$.next(false);
    auth.user$.next({ sub: 'auth0|learner', email: 'learner@example.com' });
    clearPendingGuestSessions();
    deletion = new Subject<void>();
    userApi.deleteMe.mockReset().mockReturnValue(deletion);
    sync.setSyncPaused.mockClear();
    auth.loginWithRedirect.mockClear();
    auth.logout.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: auth },
        { provide: UserApiService, useValue: userApi },
        {
          provide: MAT_DIALOG_DEFAULT_OPTIONS,
          useValue: { enterAnimationDuration: 0, exitAnimationDuration: 0 },
        },
        {
          provide: LearningSessionSyncService,
          useValue: sync,
        },
      ],
    });
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/learn?from=header#session');
    fixture = TestBed.createComponent(App);
    app = fixture.componentInstance;
  });

  afterEach(() => {
    clearPendingGuestSessions();
    vi.restoreAllMocks();
  });

  it('does not delete a profile when confirmation is cancelled', async () => {
    auth.isAuthenticated$.next(true);
    fixture.detectChanges();
    app['requestDeleteProfile']();
    const dialog = TestBed.inject(MatDialog).openDialogs[0];
    const closed = firstValueFrom(dialog.afterClosed());
    dialog.close();
    await closed;

    expect(userApi.deleteMe).not.toHaveBeenCalled();
    expect(auth.logout).not.toHaveBeenCalled();
  });

  it('keeps the user signed in and their pending sessions after failed deletion', () => {
    auth.isAuthenticated$.next(true);
    fixture.detectChanges();
    const pending = createTestSession();
    appendPendingGuestSession(pending, 'auth0|learner');
    app['requestDeleteProfile']();
    app['confirmDeleteProfile']();
    app['confirmDeleteProfile']();
    expect(userApi.deleteMe).toHaveBeenCalledTimes(1);
    expect(sync.setSyncPaused).toHaveBeenCalledWith(true);
    deletion.error(
      new HttpErrorResponse({ status: 503, error: { detail: 'Deletion unavailable' } }),
    );

    expect(app['profileDeleted']()).toBe(false);
    expect(app['profileDeletionError']()).toBe('Deletion unavailable');
    expect(app['deletingProfile']()).toBe(false);
    expect(auth.logout).not.toHaveBeenCalled();
    expect(getPendingGuestSessions()).toEqual([pending]);
    expect(sync.setSyncPaused).toHaveBeenLastCalledWith(false);
  });

  it('clears only the deleted owner sessions and logs out to the application homepage after success', () => {
    auth.isAuthenticated$.next(true);
    fixture.detectChanges();
    const owned = createTestSession();
    const other = createTestSession();
    const guest = createTestSession();
    appendPendingGuestSession(owned, 'auth0|learner');
    appendPendingGuestSession(other, 'auth0|other');
    appendPendingGuestSession(guest);
    app['requestDeleteProfile']();
    app['confirmDeleteProfile']();
    expect(getPendingGuestSessions()).toEqual([owned, other, guest]);

    deletion.next();
    deletion.complete();

    expect(getPendingGuestSessions()).toEqual([other, guest]);
    expect(app['profileDeleted']()).toBe(true);
    expect(auth.logout).toHaveBeenCalledExactlyOnceWith({
      logoutParams: { returnTo: new URL('.', document.baseURI).href },
    });
    expect(sync.setSyncPaused).toHaveBeenLastCalledWith(true);
  });

  it('ignores a deletion response after switching accounts', () => {
    auth.isAuthenticated$.next(true);
    fixture.detectChanges();
    app['requestDeleteProfile']();
    app['confirmDeleteProfile']();
    auth.user$.next({ sub: 'auth0|other', email: 'other@example.com' });
    deletion.next();

    expect(auth.logout).not.toHaveBeenCalled();
    expect(app['profileDeleted']()).toBe(false);
    expect(app['deletingProfile']()).toBe(false);
    expect(app['profileDeletionError']()).toContain('outcome could not be confirmed');
  });

  it('keeps an active deletion tied to its owner during a temporary profile gap', () => {
    auth.isAuthenticated$.next(true);
    fixture.detectChanges();
    app['requestDeleteProfile']();
    app['confirmDeleteProfile']();
    auth.user$.next(undefined);
    auth.user$.next({ sub: 'auth0|learner', email: 'learner@example.com' });
    expect(app['deletingProfile']()).toBe(true);

    deletion.next();
    deletion.complete();
    expect(app['profileDeleted']()).toBe(true);
    expect(auth.logout).toHaveBeenCalledTimes(1);
  });

  it('starts login with the current return URL', () => {
    app['logIn']();

    expect(auth.loginWithRedirect).toHaveBeenCalledExactlyOnceWith({
      appState: { target: '/learn?from=header#session' },
    });
  });

  it.each(['/', '/elementary/'])('logs out to the %s application base', (baseHref) => {
    const baseUrl = new URL(baseHref, window.location.origin).href;
    vi.spyOn(document, 'baseURI', 'get').mockReturnValue(baseUrl);

    app['logOut']();

    expect(auth.logout).toHaveBeenCalledExactlyOnceWith({
      logoutParams: { returnTo: baseUrl },
    });
  });
});
