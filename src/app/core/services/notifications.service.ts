import { HttpClient, HttpContext } from '@angular/common/http';
import { computed, DestroyRef, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { map, Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import { QUIET_ERRORS } from '../interceptors/error.interceptor';
import { ApiResponse } from '../models/api.models';
import { AuthService } from './auth.service';

export type NotificationType =
  | 'booking_new'
  | 'booking_cancelled'
  | 'arrival_overdue'
  | 'checkout_balance'
  | 'payment_overdue'
  | 'review_low'
  | 'review_new';

export interface AppNotification {
  id: number;
  type: NotificationType;
  title: string;
  body: string | null;
  /** in-app route, e.g. "/bookings/42" or "/bookings?chip=pending" */
  link: string | null;
  data: { count?: number } | null;
  read_at: string | null;
  created_at: string;
  unread: boolean;
}

export interface NotificationPage {
  items: AppNotification[];
  unread: number;
  /** server clock ('Y-m-d H:i:s'), for "5 min ago" without clock skew */
  now: string;
  pagination: { page: number; per_page: number; total: number };
}

export interface NotificationPreference {
  type: NotificationType;
  label: string;
  enabled: boolean;
  default: boolean;
}

/** Shown as a toast when they arrive while the user is elsewhere. */
export const URGENT_TYPES: readonly NotificationType[] = ['booking_new', 'arrival_overdue'];

/** How often the bell asks for the unread count while the tab is visible. */
export const POLL_MS = 45_000;

const STAFF = ['hotel_admin', 'front_desk', 'accounting'];

/**
 * The signed-in staff member's notifications (GET /api/notifications…).
 * Polls the unread count every 45 s while the tab is visible, pauses while it
 * is hidden and checks again on focus. The count call returns `latest` (newest
 * unread time): a grouped event moves its row's time, so it counts as new even
 * when the count stays the same. `arrived` fires with the newest page whenever
 * something new came in (the bell decides about toasts).
 */
@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly url = `${inject(API_BASE_URL)}/notifications`;

  readonly unread = signal(0);
  /** newest unread time seen; null = nothing unread (or not loaded yet) */
  private latest: string | null | undefined = undefined;
  /** listeners for "something new arrived" (the bell) */
  private readonly listeners = new Set<(page: NotificationPage, since: string | null) => void>();

  readonly enabled = computed(() => STAFF.includes(this.auth.user()?.role ?? ''));
  /** super admin previewing a role: read-only, no toasts */
  readonly readOnly = computed(() => !!this.auth.user()?.previewing);

  private timer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        this.check();
        this.start();
      } else {
        this.stop();
      }
    };
    const onFocus = () => this.check();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
      this.stop();
    });

    // (re)start with the session: a new user or hotel starts from scratch
    effect(() => {
      this.auth.token();
      const on = this.enabled();
      untracked(() => {
        this.latest = undefined;
        this.unread.set(0);
        this.stop();
        if (on) {
          this.check();
          if (document.visibilityState === 'visible') this.start();
        }
      });
    });
  }

  /**
   * Run `fn` with the newest page whenever new notifications arrive (not on
   * the first load). `since`: the newest unread time seen before, so anything
   * newer than it is what just arrived (or was grouped into).
   */
  onArrival(fn: (page: NotificationPage, since: string | null) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  list(page = 1, perPage = 20): Observable<NotificationPage> {
    return this.http
      .get<ApiResponse<NotificationPage>>(this.url, { params: { page, per_page: perPage }, context: quiet() })
      .pipe(map((res) => res.data));
  }

  markRead(id: number): Observable<unknown> {
    this.unread.update((n) => Math.max(0, n - 1));
    return this.http.patch(`${this.url}/${id}/read`, {}, { context: quiet() });
  }

  markAllRead(): Observable<unknown> {
    this.unread.set(0);
    this.latest = null;
    return this.http.post(`${this.url}/read-all`, {}, { context: quiet() });
  }

  preferences(): Observable<NotificationPreference[]> {
    return this.http.get<ApiResponse<NotificationPreference[]>>(`${this.url}/preferences`).pipe(map((res) => res.data));
  }

  savePreferences(changes: Partial<Record<NotificationType, boolean>>): Observable<NotificationPreference[]> {
    return this.http
      .put<ApiResponse<NotificationPreference[]>>(`${this.url}/preferences`, changes)
      .pipe(map((res) => res.data));
  }

  /** ask for the unread count now (the poll, focus, or after the panel changed something) */
  check(): void {
    if (!this.enabled()) return;
    this.http.get<ApiResponse<{ unread: number; latest: string | null }>>(`${this.url}/unread-count`, { context: quiet() }).subscribe({
      next: ({ data }) => {
        const first = this.latest === undefined;
        const since = this.latest ?? null;
        const isNew = !first && data.latest !== null && (since === null || data.latest > since);
        this.unread.set(data.unread);
        this.latest = data.latest;
        if (isNew && this.listeners.size) {
          this.list(1, 10).subscribe({ next: (page) => this.listeners.forEach((fn) => fn(page, since)), error: () => undefined });
        }
      },
      // a failed poll keeps the last count; the next one tries again
      error: () => undefined,
    });
  }

  private start(): void {
    if (this.timer || !this.enabled()) return;
    this.timer = setInterval(() => this.check(), POLL_MS);
  }

  private stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}

/** the bell is a top-bar widget: its failures stay in the bell, never the 403/500 page */
const quiet = () => new HttpContext().set(QUIET_ERRORS, true);

/** "just now", "5 min ago", "3 h ago", "yesterday", "Dec 12" — against the server's clock */
export function timeAgo(at: string, now: string): string {
  const t = Date.parse(at.replace(' ', 'T'));
  const n = Date.parse(now.replace(' ', 'T'));
  const min = Math.max(0, Math.round((n - t) / 60_000));
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  if (h < 48) return 'yesterday';
  return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

