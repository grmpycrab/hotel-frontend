/**
 * What the sign-in page remembers on this browser (localStorage): the login
 * ID, only when the user ticks "Remember username" (off by default: front
 * desk computers are often shared). Never the password.
 *
 * Kept per sign-in page ("scope": the hotel's slug on a hotel's page,
 * 'platform' on the platform page), so one hotel's page never fills in
 * another hotel's login ID.
 */
const USERNAME_KEY = 'hotel-login-username';

const keyFor = (scope: string): string => `${USERNAME_KEY}:${scope}`;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // storage blocked (privacy mode): nothing remembered
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    // storage blocked: nothing remembered
  }
}

export const loginMemory = {
  username: (scope: string): string | null => read(keyFor(scope)),
  /** null forgets it (the box was left unticked) */
  setUsername: (scope: string, login: string | null): void => write(keyFor(scope), login),
};

/**
 * Drops what older builds stored: the last hotel's logo and an unscoped
 * login ID. Called at start-up (App); kept apart from loginMemory so the
 * start-up bundle doesn't carry the rest.
 */
export function forgetLegacyLoginMemory(): void {
  try {
    localStorage.removeItem('hotel-login-logo');
    localStorage.removeItem(USERNAME_KEY);
  } catch {
    // storage blocked: nothing stored
  }
}
