import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, Injector, signal } from '@angular/core';
import { Router } from '@angular/router';
import { map, Observable, tap } from 'rxjs';

import { API_BASE_URL, PLATFORM_DOMAIN } from '../config/api.config';
import { ApiResponse, AuthUser, LoginResult, PreviewOptions, PreviewTarget, Role } from '../models/api.models';
import { PublicSiteService, subdomainSlug } from './public-site.service';

const STORAGE_KEY = 'hotel-auth';

interface StoredSession {
  token: string;
  expiresAt: number; // unix seconds
  user: AuthUser;
  /** development: the hotel whose sign-in page (/h/{slug}/login) started this session */
  site?: string;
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
  private readonly injector = inject(Injector);

  private readonly session = signal<StoredSession | null>(this.restore());
  private expiryTimer: ReturnType<typeof setTimeout> | undefined;

  readonly user = computed(() => this.session()?.user ?? null);
  readonly token = computed(() => this.session()?.token ?? null);
  readonly isAuthenticated = computed(() => this.session() !== null);
  readonly mustChangePassword = computed(() => this.session()?.user.must_change_password === true);

  /** The hotel's subdomain this app runs on (production), else null. */
  private readonly hostSite = subdomainSlug(location.hostname, inject(PLATFORM_DOMAIN));

  /**
   * The hotel address the app is on: its subdomain in production; in
   * development, the hotel whose /h/{slug}/login started the session.
   * Sent with every API request (X-Innora-Site), which then must belong to
   * that hotel. null: the platform address.
   */
  readonly site = computed(() => this.hostSite ?? this.session()?.site ?? null);

  constructor() {
    this.scheduleExpiry(this.session());
  }

  /** `login` is a staff login ID (SEA-FD-001) or, for guests, an email address. */
  /**
   * Staff (login ID) or email sign-in. An email with accounts at several
   * hotels answers 409 with errors.hotels; call again with the chosen slug.
   * `site`: the hotel whose sign-in page this is; then only its staff may
   * sign in (any refusal is the wrong-password 401).
   */
  login(login: string, password: string, hotel?: string, site?: string | null): Observable<AuthUser> {
    return this.startSession(
      this.http.post<ApiResponse<LoginResult>>(`${this.apiUrl}/auth/login`, {
        login,
        password,
        ...(hotel ? { hotel } : {}),
        ...(site ? { site } : {}),
      }),
      site ?? null,
    );
  }

  /**
   * Guest sign-in on a hotel's public page with the guest's Innora account.
   * May fail with 409 and a step (see guestStep()): consent_required (first
   * visit to this hotel) or password_reset_required.
   */
  publicLogin(slug: string, email: string, password: string): Observable<AuthUser> {
    return this.startSession(
      this.http.post<ApiResponse<LoginResult>>(`${this.apiUrl}/public/hotels/${encodeURIComponent(slug)}/auth/login`, { email, password }),
    );
  }

  /**
   * Guest sign-up on a hotel's public page: creates the Innora account and
   * the profile at this hotel, and signs in. 409 when the email has an account.
   */
  register(slug: string, account: { name: string; email: string; password: string; phone?: string | null }): Observable<AuthUser> {
    return this.startSession(
      this.http.post<ApiResponse<LoginResult>>(`${this.apiUrl}/public/hotels/${encodeURIComponent(slug)}/auth/register`, account),
    );
  }

  /** First sign-in at a hotel: share the account's details with it (consent token from the 409). */
  consent(slug: string, consentToken: string): Observable<AuthUser> {
    return this.startSession(
      this.http.post<ApiResponse<LoginResult>>(`${this.apiUrl}/public/hotels/${encodeURIComponent(slug)}/auth/consent`, {
        consent_token: consentToken,
      }),
    );
  }

  /** Choose a new password after signing in with one the account merge did not keep. */
  passwordReset(slug: string, resetToken: string, newPassword: string): Observable<AuthUser> {
    return this.startSession(
      this.http.post<ApiResponse<LoginResult>>(`${this.apiUrl}/public/hotels/${encodeURIComponent(slug)}/auth/password-reset`, {
        reset_token: resetToken,
        new_password: newPassword,
      }),
    );
  }

  /**
   * One-time code (single use, 60 s) to continue the current guest session
   * at another hotel. Only the code crosses sites, never the token.
   */
  handoffCode(slug: string): Observable<string> {
    return this.http
      .post<ApiResponse<{ code: string }>>(`${this.apiUrl}/public/hotels/${encodeURIComponent(slug)}/auth/handoff`, {})
      .pipe(map((res) => res.data.code));
  }

  /** Exchange a hand-off code at its hotel for a session there (or 409 consent_required). */
  exchangeHandoff(slug: string, code: string): Observable<AuthUser> {
    return this.startSession(
      this.http.post<ApiResponse<LoginResult>>(`${this.apiUrl}/public/hotels/${encodeURIComponent(slug)}/auth/exchange`, { code }),
    );
  }

  /** Changes the password; the API answers with a fresh token without the forced-change flag. */
  changePassword(currentPassword: string, newPassword: string): Observable<AuthUser> {
    return this.startSession(
      this.http.post<ApiResponse<LoginResult>>(`${this.apiUrl}/auth/change-password`, {
        current_password: currentPassword,
        new_password: newPassword,
      }),
    );
  }

  /** Staff only: asks the hotel's admins to reset the password. Resolves to the API's message. */
  forgotPassword(login: string, site?: string | null): Observable<string> {
    return this.http
      .post<ApiResponse<null>>(`${this.apiUrl}/auth/forgot-password`, site ? { login, site } : { login })
      .pipe(map((res) => res.message));
  }

  /** super_admin "View as": roles and hotels that can be previewed. */
  previewOptions(): Observable<PreviewOptions> {
    return this.http
      .get<ApiResponse<PreviewOptions>>(`${this.apiUrl}/auth/view-as`)
      .pipe(map((res) => res.data));
  }

  /** Switches the session to a read-only preview of `role` at `hotelId`, or back with 'super_admin'. */
  viewAs(role: PreviewTarget['role'] | 'super_admin', hotelId?: number): Observable<AuthUser> {
    return this.startSession(
      this.http.post<ApiResponse<LoginResult>>(`${this.apiUrl}/auth/view-as`, { role, hotel_id: hotelId }),
    );
  }

  /** `site` defaults to the current session's (a password change or preview keeps it). */
  private startSession(request: Observable<ApiResponse<LoginResult>>, site: string | null | undefined = this.session()?.site): Observable<AuthUser> {
    return request.pipe(
      map((res) => res.data),
      tap((data) => this.setSession({ token: data.token, expiresAt: data.expires_at, user: data.user, ...(site ? { site } : {}) })),
      map((data) => data.user),
    );
  }

  /** Clear the session; optionally send the user to the login page. */
  /** `reason` is shown on the login page (e.g. "Account deactivated."). */
  logout(options: { redirect?: boolean; returnUrl?: string; reason?: string } = {}): void {
    const loginPath = this.loginPath();
    this.setSession(null);

    if (options.redirect) {
      // Never come back to the login page itself (that nests ?returnUrl=/login?returnUrl=…).
      const returnUrl = options.returnUrl && !isLoginUrl(options.returnUrl) ? options.returnUrl : undefined;
      const queryParams = { returnUrl, reason: options.reason || undefined };
      void this.router.navigate([loginPath], { queryParams });
    }
  }

  /** This address's sign-in page: /login, or /h/{slug}/login for a development hotel session. */
  loginPath(): string {
    const site = this.hostSite === null ? this.session()?.site : undefined;
    return site ? `/h/${encodeURIComponent(site)}/login` : '/login';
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
      // A hotel's public page stays put (it works signed out); elsewhere go to /login.
      () => this.logout({ redirect: !this.injector.get(PublicSiteService).isPublicPath(this.router.url), returnUrl: this.router.url }),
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
        typeof session.user?.role === 'string' &&
        (session.site === undefined || (typeof session.site === 'string' && /^[a-z0-9-]+$/.test(session.site)));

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

function isLoginUrl(url: string): boolean {
  return /^(\/h\/[^/?#]+)?\/login(?:[/?#]|$)/.test(url);
}
