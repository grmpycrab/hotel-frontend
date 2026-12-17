import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import {
  AppNotification,
  NotificationPage,
  NotificationsService,
  timeAgo,
} from '../../core/services/notifications.service';
import { NotificationBell } from './notification-bell';
import { ToastService } from './toast';

describe('timeAgo', () => {
  const now = '2026-12-17 12:00:00';
  it('reads like the panel shows it', () => {
    expect(timeAgo('2026-12-17 11:59:40', now)).toBe('just now');
    expect(timeAgo('2026-12-17 11:55:00', now)).toBe('5 min ago');
    expect(timeAgo('2026-12-17 09:00:00', now)).toBe('3 h ago');
    expect(timeAgo('2026-12-16 08:00:00', now)).toBe('yesterday');
    expect(timeAgo('2026-12-10 08:00:00', now)).toBe('Dec 10');
  });
  it('never goes negative when the clocks differ', () => {
    expect(timeAgo('2026-12-17 12:03:00', now)).toBe('just now');
  });
});

describe('NotificationBell toasts', () => {
  let arrive: (page: NotificationPage, since: string | null) => void;
  let readOnly: ReturnType<typeof signal<boolean>>;
  let toasts: ToastService;

  const note = (id: number, type: AppNotification['type'], at: string, link = `/bookings/${id}`): AppNotification =>
    ({ id, type, title: `Note ${id}`, body: null, link, data: null, unread: true, read_at: null, created_at: at }) as AppNotification;
  const page = (...items: AppNotification[]): NotificationPage =>
    ({ items, unread: items.length, now: '2026-12-17 12:00:00', pagination: {} }) as NotificationPage;

  beforeEach(() => {
    readOnly = signal(false);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: NotificationsService,
          useValue: {
            unread: signal(0),
            readOnly,
            onArrival: (fn: typeof arrive) => ((arrive = fn), () => undefined),
          },
        },
      ],
    });
    toasts = TestBed.inject(ToastService);
    TestBed.createComponent(NotificationBell).detectChanges();
  });

  it('shows one toast for a new urgent notification', () => {
    arrive(page(note(1, 'booking_new', '2026-12-17 11:59:00')), '2026-12-17 11:00:00');
    expect(toasts.toasts().map((t) => t.message)).toEqual(['Note 1']);
  });

  it('replaces the toast with a count instead of stacking', () => {
    arrive(page(note(1, 'booking_new', '2026-12-17 11:58:00')), '2026-12-17 11:00:00');
    arrive(page(note(2, 'arrival_overdue', '2026-12-17 11:59:00')), '2026-12-17 11:58:00');
    expect(toasts.toasts().map((t) => t.message)).toEqual(['2 new notifications']);
  });

  it('stays quiet for non-urgent, already seen, or read-only', () => {
    arrive(page(note(1, 'review_low', '2026-12-17 11:59:00')), '2026-12-17 11:00:00');
    arrive(page(note(2, 'booking_new', '2026-12-17 10:00:00')), '2026-12-17 11:00:00');
    readOnly.set(true);
    arrive(page(note(3, 'booking_new', '2026-12-17 11:59:30')), '2026-12-17 11:00:00');
    expect(toasts.toasts()).toEqual([]);
  });
});
