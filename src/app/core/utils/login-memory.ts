/**
 * What the sign-in page remembers on this browser (localStorage):
 *
 * - The login ID, only when the user ticks "Remember username" (off by
 *   default: front desk computers are often shared). Never the password.
 * - The public logo URL of the last hotel whose staff signed in here, so
 *   the sign-in page can show it. Nothing else about the hotel.
 *
 * Storage can be unavailable (private mode, blocked cookies): every call
 * fails quietly and the page falls back to its defaults.
 */
const USERNAME_KEY = 'hotel-login-username';
const LOGO_KEY = 'hotel-login-logo';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    // storage unavailable: nothing is remembered
  }
}

export const loginMemory = {
  username: (): string | null => read(USERNAME_KEY),
  /** null forgets it (the box was left unticked) */
  setUsername: (login: string | null): void => write(USERNAME_KEY, login),

  /** Only a same-site path (no scheme, not //host) or an http(s) URL is used as an image source. */
  hotelLogo: (): string | null => {
    const url = read(LOGO_KEY);
    return url && /^(https?:\/\/|(?![a-z][a-z0-9+.-]*:|\/\/))/i.test(url) ? url : null;
  },
  /** null forgets it (that hotel has no logo) */
  setHotelLogo: (url: string | null): void => write(LOGO_KEY, url),
};
