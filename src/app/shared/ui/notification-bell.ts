import { Component, computed, DestroyRef, ElementRef, HostListener, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AppNotification,
  NotificationPage,
  NotificationsService,
  NotificationType,
  timeAgo,
  URGENT_TYPES,
} from '../../core/services/notifications.service';
import { IconComponent, IconName } from '../components/icon/icon.component';
import { FabCover } from './fab';
import { ToastService } from './toast';

/** icon and status colour per type (status tokens, never a series colour) */
const LOOK: Record<NotificationType, { icon: IconName; tone: 'info' | 'warning' | 'danger' | 'neutral' | 'rating' }> = {
  booking_new: { icon: 'calendar', tone: 'info' },
  booking_cancelled: { icon: 'ban', tone: 'neutral' },
  arrival_overdue: { icon: 'clock', tone: 'warning' },
  checkout_balance: { icon: 'wallet', tone: 'warning' },
  payment_overdue: { icon: 'wallet', tone: 'danger' },
  review_low: { icon: 'star', tone: 'danger' },
  review_new: { icon: 'star', tone: 'rating' },
};

/**
 * Bell in the top bar (hotel staff): unread badge, and a panel with the latest
 * notifications. Clicking one marks it read and opens its page; "Mark all
 * read" at the top. Urgent types arriving while the user is on another page
 * show one toast (several become "3 new notifications"). In role preview the
 * bell is read-only and never toasts.
 */
@Component({
  selector: 'app-notification-bell',
  imports: [IconComponent],
  template: `
    <button
      type="button"
      class="bell"
      [attr.aria-label]="label()"
      [attr.aria-expanded]="open()"
      aria-haspopup="dialog"
      aria-controls="notification-panel"
      (click)="toggle()"
    >
      <app-icon name="bell" />
      <!-- fixed width, tabular digits: the badge never resizes the button -->
      <span class="badge" [class.on]="unread() > 0" aria-hidden="true">{{ unread() > 99 ? '99+' : unread() || '' }}</span>
    </button>

    @if (open()) {
      <div id="notification-panel" class="panel" role="dialog" aria-label="Notifications">
        <header>
          <h2>Notifications</h2>
          @if (!readOnly() && unread() > 0) {
            <button type="button" class="link" (click)="markAll()">Mark all read</button>
          }
        </header>

        @if (page() === null) {
          <ul aria-busy="true" aria-label="Loading notifications">
            @for (i of [0, 1, 2]; track i) {
              <li class="row skeleton">
                <span class="type-icon app-bone"></span>
                <span class="text">
                  <strong><span class="app-bone" style="--w: 80%"></span></strong>
                  <span class="meta"><span class="app-bone" style="--w: 4rem"></span></span>
                </span>
              </li>
            }
          </ul>
        } @else if (loadFailed()) {
          <div class="empty" role="alert">
            <app-icon name="bell" />
            <p>Couldn't load notifications.</p>
            <button type="button" class="link" (click)="retry()">Try again</button>
          </div>
        } @else if (page()!.items.length === 0) {
          <div class="empty">
            <app-icon name="bell" />
            <p>You're all caught up.</p>
            <p class="meta">New bookings, cancellations and other updates for you will show here.</p>
          </div>
        } @else {
          <ul class="app-fade-in">
            @for (n of page()!.items; track n.id) {
              <li>
                <button type="button" class="row" [class.unread]="n.unread" (click)="openOne(n)">
                  <span class="type-icon" [attr.data-tone]="look(n).tone" aria-hidden="true"><app-icon [name]="look(n).icon" /></span>
                  <span class="text">
                    <strong>{{ n.title }}</strong>
                    @if (n.body) { <span class="body">{{ n.body }}</span> }
                    <span class="meta">{{ ago(n) }}</span>
                  </span>
                  @if (n.unread) { <span class="dot" aria-label="Unread"></span> }
                </button>
              </li>
            }
          </ul>
        }
        @if (readOnly()) {
          <p class="meta preview-note">Preview: notifications are read-only.</p>
        }
      </div>
    }
  `,
  styleUrl: './notification-bell.scss',
})
export class NotificationBell {
  private readonly api = inject(NotificationsService);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);
  private readonly host = inject(ElementRef<HTMLElement>);

  protected readonly unread = this.api.unread;
  protected readonly readOnly = this.api.readOnly;
  protected readonly open = signal(false);
  /** null while the first page loads */
  protected readonly page = signal<NotificationPage | null>(null);
  protected readonly loadFailed = signal(false);
  protected readonly label = computed(() =>
    this.unread() ? `Notifications, ${this.unread()} unread` : 'Notifications',
  );

  /** the one notification toast on screen, replaced (not stacked) by the next */
  private toastId: number | null = null;
  private pendingToasts = 0;

  constructor() {
    inject(FabCover).coverWhile(this.open);
    const off = this.api.onArrival((p, since) => {
      if (this.open()) this.page.set(p);
      this.toastFor(p, since);
    });
    inject(DestroyRef).onDestroy(off);
    // navigating closes the panel
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe(() => this.open.set(false));
  }

  protected look(n: AppNotification) {
    return LOOK[n.type] ?? { icon: 'bell' as IconName, tone: 'neutral' as const };
  }

  protected ago(n: AppNotification): string {
    return timeAgo(n.created_at, this.page()?.now ?? n.created_at);
  }

  protected toggle(): void {
    this.open.update((o) => !o);
    if (this.open()) this.load();
  }

  protected openOne(n: AppNotification): void {
    if (n.unread && !this.readOnly()) {
      this.api.markRead(n.id).subscribe({ error: () => this.api.check() });
      this.page.update((p) => p && { ...p, items: p.items.map((i) => (i.id === n.id ? { ...i, unread: false } : i)) });
    }
    this.open.set(false);
    if (n.link) void this.router.navigateByUrl(n.link);
  }

  protected markAll(): void {
    this.api.markAllRead().subscribe({ error: () => this.api.check() });
    this.page.update((p) => p && { ...p, unread: 0, items: p.items.map((i) => ({ ...i, unread: false })) });
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.open()) {
      this.open.set(false);
      this.host.nativeElement.querySelector('button.bell')?.focus();
    }
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(e: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(e.target as Node)) this.open.set(false);
  }

  protected retry(): void {
    this.page.set(null);
    this.load();
  }

  private load(): void {
    this.loadFailed.set(false);
    this.api.list(1, 20).subscribe({
      next: (p) => this.page.set(p),
      error: () => {
        this.loadFailed.set(true);
        this.page.set({ items: [], unread: this.unread(), now: '', pagination: { page: 1, per_page: 20, total: 0 } });
      },
    });
  }

  /** one toast for urgent arrivals the user isn't already looking at */
  private toastFor(p: NotificationPage, since: string | null): void {
    if (this.readOnly() || this.open()) return;
    const here = this.router.url.split('?')[0];
    const urgent = p.items.filter(
      (n) => n.unread && URGENT_TYPES.includes(n.type) && (n.link ?? '').split('?')[0] !== here && (since === null || n.created_at > since),
    );
    if (!urgent.length) return;

    if (this.toastId !== null && this.toasts.toasts().some((t) => t.id === this.toastId)) {
      this.toasts.dismiss(this.toastId);
      this.pendingToasts += urgent.length;
    } else {
      this.pendingToasts = urgent.length;
    }
    const first = urgent[0];
    const many = this.pendingToasts > 1;
    this.toastId = this.toasts.info(many ? `${this.pendingToasts} new notifications` : first.title, {
      label: 'View',
      run: () => (many || !first.link ? this.toggle() : this.openOne(first)),
    });
  }

}
