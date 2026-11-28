export const REGISTRATION_INVITATION_PREFERENCE_KEY = 'elementary.hide-registration-invitation';

export function isRegistrationInvitationHidden(): boolean {
  try {
    return localStorage.getItem(REGISTRATION_INVITATION_PREFERENCE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function hideRegistrationInvitation(): void {
  try {
    localStorage.setItem(REGISTRATION_INVITATION_PREFERENCE_KEY, 'true');
  } catch {
    // A blocked preference must not prevent dismissal or guest learning.
  }
}
