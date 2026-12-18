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

/** Keys older builds wrote: the last hotel's logo, and an unscoped login ID. */
const LEGACY_KEYS = ['hotel-login-logo', USERNAME_KEY];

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
  /** Drops what older builds stored (run once at start-up). */
  forgetLegacy: (): void => LEGACY_KEYS.forEach((key) => write(key, null)),
};
