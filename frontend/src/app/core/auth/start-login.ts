import type { AuthService } from '@auth0/auth0-angular';
import type { Observable } from 'rxjs';

export function startLogin(auth: AuthService, target: string, signUp = false): Observable<void> {
  return auth.loginWithRedirect({
    appState: { target },
    ...(signUp ? { authorizationParams: { screen_hint: 'signup' } } : {}),
  });
}
