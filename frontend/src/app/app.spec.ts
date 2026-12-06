import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from '@auth0/auth0-angular';
import { BehaviorSubject, of } from 'rxjs';

import { App } from './app';
import { LearningSessionSyncService } from './learning/services/learning-session-sync.service';

describe('App authentication actions', () => {
  const auth = {
    isLoading$: of(false),
    isAuthenticated$: new BehaviorSubject(false),
    user$: of({ sub: 'auth0|learner', email: 'learner@example.com' }),
    error$: of(null),
    loginWithRedirect: vi.fn(() => of(void 0)),
    logout: vi.fn(() => of(void 0)),
  };
  let app: App;
  let fixture: ComponentFixture<App>;

  beforeEach(() => {
    auth.isAuthenticated$.next(false);
    auth.loginWithRedirect.mockClear();
    auth.logout.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: auth },
        {
          provide: LearningSessionSyncService,
          useValue: { apiStatus: signal('idle').asReadonly() },
        },
      ],
    });
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/learn?from=header#session');
    app = TestBed.createComponent(App).componentInstance;
  });

  afterEach(() => {
    vi.restoreAllMocks();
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
