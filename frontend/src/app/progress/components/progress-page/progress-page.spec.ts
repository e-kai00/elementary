import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '@auth0/auth0-angular';
import { BehaviorSubject, of, Subject } from 'rxjs';

import { createTestSession } from '../../../../testing/create-test-session';
import { routes } from '../../../app.routes';
import type { CompletedLearningSession } from '../../../learning/models/learning-session.model';
import { LearningSessionApiService } from '../../../learning/services/learning-session-api.service';
import { ProgressPageComponent } from './progress-page';

const first = createTestSession({ answers: [] });
const second = createTestSession({ answers: [] });

describe('ProgressPageComponent', () => {
  let authenticated: BehaviorSubject<boolean>;
  let identity: BehaviorSubject<{ sub: string }>;
  let response: Subject<CompletedLearningSession[]>;
  let page: ProgressPageComponent;
  const sessionApi = { getSessions: vi.fn(() => of([] as CompletedLearningSession[])) };

  beforeEach(() => {
    authenticated = new BehaviorSubject(true);
    identity = new BehaviorSubject({ sub: 'auth0|first' });
    response = new Subject<CompletedLearningSession[]>();
    sessionApi.getSessions.mockReset().mockReturnValue(response);
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { isAuthenticated$: authenticated, user$: identity } },
        { provide: LearningSessionApiService, useValue: sessionApi },
      ],
    });
    page = TestBed.runInInjectionContext(() => new ProgressPageComponent());
  });

  it('requests authenticated session history and exposes the response', () => {
    expect(sessionApi.getSessions).toHaveBeenCalledTimes(1);
    expect(page['history']()).toEqual({ status: 'loading', sessions: [] });

    response.next([first]);

    expect(page['history']()).toEqual({ status: 'loaded', sessions: [first] });
  });

  it('sets the history state to error when the API fails', () => {
    response.error(new Error('API unavailable'));
    expect(page['history']()).toEqual({ status: 'error', sessions: [] });
  });

  it('clears loaded history on logout and ignores stale responses', () => {
    response.next([first]);
    expect(page['history']().sessions).toEqual([first]);

    authenticated.next(false);
    response.next([second]);

    expect(page['history']()).toEqual({ status: 'signed-out', sessions: [] });
    expect(sessionApi.getSessions).toHaveBeenCalledTimes(1);
  });

  it('clears history on account changes and ignores the previous account response', () => {
    response.next([first]);
    const nextResponse = new Subject<CompletedLearningSession[]>();
    sessionApi.getSessions.mockReturnValueOnce(nextResponse);

    identity.next({ sub: 'auth0|other' });
    expect(sessionApi.getSessions).toHaveBeenCalledTimes(2);
    expect(page['history']()).toEqual({ status: 'loading', sessions: [] });

    nextResponse.next([second]);
    response.next([first]);
    expect(page['history']()).toEqual({ status: 'loaded', sessions: [second] });
  });
});

describe('progress route authentication', () => {
  it('redirects unauthenticated progress requests to Auth0', async () => {
    const auth = {
      isAuthenticated$: of(false),
      loginWithRedirect: vi.fn(() => of(void 0)),
    };
    const sessionApi = { getSessions: vi.fn(() => of([])) };
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: AuthService, useValue: auth },
        { provide: LearningSessionApiService, useValue: sessionApi },
      ],
    });
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/progress');

    expect(page).toBeNull();
    expect(sessionApi.getSessions).not.toHaveBeenCalled();
    expect(auth.loginWithRedirect).toHaveBeenCalledExactlyOnceWith({
      appState: { target: '/progress' },
    });
  });
});
