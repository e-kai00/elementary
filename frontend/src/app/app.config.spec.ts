
import { TestBed } from '@angular/core/testing';
import { AuthClientConfig } from '@auth0/auth0-angular';

describe('Auth0 callback URL', () => {
  let base: HTMLBaseElement;
  let originalHref: string | null;
  let createdBase: boolean;

  beforeEach(() => {
    const existing = document.querySelector('base');
    createdBase = existing === null;
    base = existing ?? document.createElement('base');
    originalHref = base.getAttribute('href');

    if (createdBase) {
      document.head.prepend(base);
    }

    vi.resetModules();
  });

  afterEach(() => {
    TestBed.resetTestingModule();

    if (createdBase) {
      base.remove();
    } else if (originalHref === null) {
      base.removeAttribute('href');
    } else {
      base.setAttribute('href', originalHref);
    }
  });

  it.each(['/', '/elementary/'])(
    'uses the correct Auth0 callback URL for %s',
    async (baseHref) => {
      base.setAttribute('href', baseHref);

      const { appConfig } = await import('./app.config');

      TestBed.configureTestingModule({
        providers: appConfig.providers,
      });

      const config = TestBed.inject(AuthClientConfig).get();

      expect(config?.authorizationParams?.['redirect_uri']).toBe(
        new URL(baseHref, window.location.origin).href,
      );
    },
  );
});
