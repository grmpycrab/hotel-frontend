import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { map, Observable, tap } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { ApiResponse, AuthUser, LoginResult, Role } from '../models/api.models';

const STORAGE_KEY = 'hotel-auth';

interface StoredSession {
  token: string;
  expiresAt: number; // unix seconds
  user: AuthUser;
}

/**
 * Holds the JWT and the logged-in user.
 *
 * The token is kept in localStorage so a page reload keeps the user signed
 * in, and is dropped automatically when it expires. The interceptor reads
 * token() for every API request; hotel_id/role in the token are what the API
 * trusts — the copy of `user` here is only for the UI.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly apiUrl = inject(API_BASE_URL);

  private readonly session = signal<StoredSession | null>(this.restore());
  private expiryTimer: ReturnType<typeof setTimeout> | undefined;

  readonly user = computed(() => this.session()?.user ?? null);
  readonly token = computed(() => this.session()?.token ?? null);
  readonly isAuthenticated = computed(() => this.session() !== null);

  constructor() {
    this.scheduleExpiry(this.session());
  }

  login(email: string, password: string): Observable<AuthUser> {
    return this.http
      .post<ApiResponse<LoginResult>>(`${this.apiUrl}/auth/login`, { email, password })
      .pipe(
        map((res) => res.data),
        tap((data) =>
          this.setSession({ token: data.token, expiresAt: data.expires_at, user: data.user }),
        ),
        map((data) => data.user),
      );
  }

  /** Clear the session; optionally send the user to the login page. */
  logout(options: { redirect?: boolean; returnUrl?: string } = {}): void {
    this.setSession(null);

    if (options.redirect) {
      const queryParams = options.returnUrl ? { returnUrl: options.returnUrl } : undefined;
      void this.router.navigate(['/login'], { queryParams });
    }
  }

  hasRole(...roles: Role[]): boolean {
    const role = this.user()?.role;
    return role !== undefined && roles.includes(role);
  }

  private setSession(session: StoredSession | null): void {
    this.session.set(session);

    if (session) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }

    this.scheduleExpiry(session);
  }

  /** Log out (and go to /login) the moment the token expires. */
  private scheduleExpiry(session: StoredSession | null): void {
    clearTimeout(this.expiryTimer);
    if (!session) {
      return;
    }

    const msLeft = session.expiresAt * 1000 - Date.now();
    this.expiryTimer = setTimeout(
      () => this.logout({ redirect: true, returnUrl: this.router.url }),
      // setTimeout overflows above ~24.8 days; tokens are far shorter.
      Math.max(0, Math.min(msLeft, 2_147_483_647)),
    );
  }

  private restore(): StoredSession | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return null;
      }

      const session = JSON.parse(raw) as StoredSession;
      const valid =
        typeof session?.token === 'string' &&
        typeof session.expiresAt === 'number' &&
        session.expiresAt * 1000 > Date.now() &&
        typeof session.user?.role === 'string';

      if (!valid) {
        localStorage.removeItem(STORAGE_KEY);
        return null;
      }

      return session;
    } catch {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
  }
}
