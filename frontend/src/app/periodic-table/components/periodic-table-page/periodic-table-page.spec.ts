import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '@auth0/auth0-angular';
import { BehaviorSubject, of, Subject } from 'rxjs';

import { routes } from '../../../app.routes';
import type { ElementDiscoveries } from '../../models/element-discoveries.model';
import { ElementApiService } from '../../services/element-api.service';
import { PeriodicTablePageComponent } from './periodic-table-page';

describe('PeriodicTablePageComponent', () => {
  let authenticated: BehaviorSubject<boolean>;
  let identity: BehaviorSubject<{ sub: string }>;
  let response: Subject<ElementDiscoveries>;
  let page: PeriodicTablePageComponent;
  const api = { getDiscoveries: vi.fn() };

  beforeEach(() => {
    authenticated = new BehaviorSubject(true);
    identity = new BehaviorSubject({ sub: 'auth0|first' });
    response = new Subject<ElementDiscoveries>();
    api.getDiscoveries.mockReset().mockReturnValue(response);
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { isAuthenticated$: authenticated, user$: identity } },
        { provide: ElementApiService, useValue: api },
      ],
    });
    page = TestBed.runInInjectionContext(() => new PeriodicTablePageComponent());
  });

  it('requests authenticated discoveries and exposes the returned IDs', () => {
    expect(api.getDiscoveries).toHaveBeenCalledTimes(1);
    expect(page['discoveries']()).toEqual({ status: 'loading', discoveredElementIds: [] });

    response.next({ discoveredElementIds: [1, 8, 118] });

    expect(page['discoveries']()).toEqual({ status: 'loaded', discoveredElementIds: [1, 8, 118] });
  });

  it('counts only distinct valid IDs and accepts an empty successful response', () => {
    response.next({ discoveredElementIds: [1, 8, 8, 118, 0, -1, 119, 1.5] });
    expect(page['discoveredCount']()).toBe(3);

    response.next({ discoveredElementIds: [] });
    expect(page['discoveries']().status).toBe('loaded');
    expect(page['discoveredCount']()).toBe(0);
  });

  it('sets the discovery state to error when the API fails', () => {
    response.error(new Error('API unavailable'));
    expect(page['discoveries']()).toEqual({ status: 'error', discoveredElementIds: [] });
  });

  it('clears loaded discoveries on logout and ignores stale responses', () => {
    response.next({ discoveredElementIds: [1, 8] });
    expect(page['discoveries']().discoveredElementIds).toEqual([1, 8]);

    authenticated.next(false);
    response.next({ discoveredElementIds: [6] });

    expect(page['discoveries']()).toEqual({ status: 'signed-out', discoveredElementIds: [] });
    expect(api.getDiscoveries).toHaveBeenCalledTimes(1);
  });

  it('clears discoveries on account changes and ignores the previous account response', () => {
    response.next({ discoveredElementIds: [1, 8] });
    const nextResponse = new Subject<ElementDiscoveries>();
    api.getDiscoveries.mockReturnValueOnce(nextResponse);

    identity.next({ sub: 'auth0|other' });
    expect(api.getDiscoveries).toHaveBeenCalledTimes(2);
    expect(page['discoveries']()).toEqual({ status: 'loading', discoveredElementIds: [] });

    nextResponse.next({ discoveredElementIds: [6] });
    response.next({ discoveredElementIds: [1, 8] });
    expect(page['discoveries']()).toEqual({ status: 'loaded', discoveredElementIds: [6] });
  });
});

describe('periodic table route authentication', () => {
  it('redirects unauthenticated periodic table requests to Auth0', async () => {
    const auth = {
      isAuthenticated$: of(false),
      loginWithRedirect: vi.fn(() => of(void 0)),
    };
    const api = { getDiscoveries: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: AuthService, useValue: auth },
        { provide: ElementApiService, useValue: api },
      ],
    });
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/periodic-table');

    expect(page).toBeNull();
    expect(api.getDiscoveries).not.toHaveBeenCalled();
    expect(auth.loginWithRedirect).toHaveBeenCalledExactlyOnceWith({
      appState: { target: '/periodic-table' },
    });
  });
});
