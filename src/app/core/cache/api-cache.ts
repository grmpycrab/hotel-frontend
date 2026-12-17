import { effect, inject, Injectable, InjectionToken } from '@angular/core';

import { AuthService } from '../services/auth.service';

/** How long a "session" entry (room types, rate plans, hotel, staff...) is reused without asking the API. */
export const CACHE_TTL_MS = new InjectionToken<number>('CACHE_TTL_MS', {
  providedIn: 'root',
  factory: () => 10 * 60_000,
});

/**
 * How each cached GET behaves (path relative to the API base, no query):
 *   swr  stale-while-revalidate: show the cached copy at once, then the fresh one
 *   ttl  reuse the cached copy for CACHE_TTL_MS, then ask the API again
 * Anything else (details, payments, public pages, auth) is never cached.
 */
export type CachePolicy = 'swr' | 'ttl';

const POLICIES: [RegExp, CachePolicy][] = [
  [/^\/(dashboard|bookings|bookings\/calendar|guests|reviews|rooms|notifications)$/, 'swr'],
  [/^\/(room-types|room-types\/\d+\/rate-plans|hotel|hotel\/public-page|staff)$/, 'ttl'],
];

/**
 * Writes that change nothing other pages cached (a notification marked read,
 * notification preferences): they don't empty the cache.
 */
export function keepsCache(path: string): boolean {
  return /^\/notifications(\/|$)/.test(path);
}

export function cachePolicy(path: string): CachePolicy | null {
  return POLICIES.find(([re]) => re.test(path))?.[1] ?? null;
}

interface Entry {
  value: unknown;
  at: number;
}

/** keeps memory bounded: the oldest entries go first */
const MAX_ENTRIES = 100;

/**
 * In-memory store behind cacheInterceptor. Every key carries the signed-in
 * user and hotel, and the whole store is emptied whenever the token changes
 * (sign-in, sign-out, role or hotel switch, preview), so nothing one user
 * loaded is ever shown to another on a shared computer.
 */
@Injectable({ providedIn: 'root' })
export class ApiCache {
  private readonly auth = inject(AuthService);
  private readonly ttl = inject(CACHE_TTL_MS);
  private readonly entries = new Map<string, Entry>();
  /** token the current entries were loaded with */
  private token: string | null = this.auth.token();

  constructor() {
    // empty the store as soon as the session changes, not only on the next read
    effect(() => this.checkToken(this.auth.token()));
  }

  /** cached value for this user + hotel + URL; `fresh` = still inside the TTL */
  get(url: string): { value: unknown; fresh: boolean } | null {
    this.checkToken(this.auth.token());
    const entry = this.entries.get(this.key(url));
    return entry ? { value: entry.value, fresh: Date.now() - entry.at < this.ttl } : null;
  }

  set(url: string, value: unknown): void {
    this.checkToken(this.auth.token());
    const key = this.key(url);
    this.entries.delete(key);
    this.entries.set(key, { value, at: Date.now() });
    while (this.entries.size > MAX_ENTRIES) this.entries.delete(this.entries.keys().next().value!);
  }

  clear(): void {
    this.entries.clear();
  }

  private checkToken(token: string | null): void {
    if (token !== this.token) {
      this.entries.clear();
      this.token = token;
    }
  }

  private key(url: string): string {
    const user = this.auth.user();
    return `${user?.id ?? '-'}|${user?.hotel_id ?? '-'}|${url}`;
  }
}
