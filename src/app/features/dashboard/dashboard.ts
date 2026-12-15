import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { filter, forkJoin, interval, Observable, of } from 'rxjs';

import { Booking, Payment, PaymentReport, Room } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { BookingsService } from '../../core/services/bookings.service';
import { PaymentsService } from '../../core/services/payments.service';
import { RoomsService } from '../../core/services/rooms.service';
import { ReviewsService } from '../../core/services/reviews.service';
import { TenantService } from '../../core/services/tenant.service';
import { addDaysIso, localStamp, relativeStamp } from '../../core/utils/dates';
import { IconComponent, IconName } from '../../shared/components/icon/icon.component';
import { Avatar, Button, Dialogs, EmptyState, ErrorState, KpiCard, KpiTrend, LiveDot, Skeleton, StatusPill, statusLabel } from '../../shared/ui';
import { BookingTimeline } from '../bookings/booking-timeline/booking-timeline';
import { DetailDrawers, DetailLink } from '../details/detail-link';
import { ReviewPrompt } from '../reviews/review-prompt';
import { openRoomDrawer } from '../details/room-drawer';
import { RoomBoard, RoomTile } from './room-board';

/** A KPI card: a number plus the context that makes it meaningful. */
interface Kpi {
  label: string;
  value: number;
  format?: (n: number) => string;
  detail: string;
  icon: IconName;
  link: string;
  progress?: number;
  sparkline?: number[];
  trend?: KpiTrend | null;
  /** highlighted: something needs the user */
  alert?: boolean;
}

interface Activity {
  key: string;
  /** API stamp, hotel time */
  at: string;
  icon: IconName;
  text: string;
  bookingId: number;
}

/** Statuses that hold a room for the night. */
const HOLDS_ROOM = ['pending', 'confirmed', 'checked_in', 'checked_out'];
/** Days of history behind the sparklines (today included). */
const HISTORY_DAYS = 7;
/** Days ahead on the timeline (today included). */
const AHEAD_DAYS = 7;
const POLL_MS = 30_000;
const FEED_SIZE = 8;

/**
 * Home screen. Answers: what is happening now, what needs me, what is next.
 * Staff (front desk / admin): occupancy, arrivals, needs action, room board,
 * activity and the next 7 days. Accounting: revenue and payments.
 * Guest: their upcoming stays. Built only from existing endpoints
 * (bookings, rooms, payments report) and refreshed every 30 seconds.
 */
@Component({
  selector: 'app-dashboard',
  imports: [
    DatePipe,
    NgTemplateOutlet,
    RouterLink,
    IconComponent,
    Avatar,
    Button,
    EmptyState,
    ErrorState,
    KpiCard,
    LiveDot,
    ReviewPrompt,
    Skeleton,
    StatusPill,
    BookingTimeline,
    DetailLink,
    RoomBoard,
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly bookings = inject(BookingsService);
  private readonly payments = inject(PaymentsService);
  private readonly roomsApi = inject(RoomsService);
  private readonly tenant = inject(TenantService);
  private readonly reviewsApi = inject(ReviewsService);
  private readonly dialogs = inject(Dialogs);
  private readonly drawers = inject(DetailDrawers);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly user = this.auth.user;
  protected readonly isStaff = this.auth.hasRole('front_desk', 'hotel_admin');
  protected readonly isFinance = this.auth.hasRole('accounting', 'hotel_admin');
  protected readonly isGuest = this.auth.hasRole('guest');

  /** the hotel's date, not the browser's */
  protected readonly today = this.tenant.today();
  protected readonly greeting = greetingFor(new Date().getHours());
  protected readonly firstName = computed(() => (this.user()?.name ?? '').split(' ')[0]);
  protected readonly aheadDays = AHEAD_DAYS;
  protected readonly plain = (n: number) => String(Math.round(n));

  /** Stays touching the last 7 and next 7 days (staff). */
  private readonly window = signal<Booking[]>([]);
  protected readonly rooms = signal<Room[]>([]);
  protected readonly upcoming = signal<Booking[]>([]);
  protected readonly report = signal<PaymentReport | null>(null);
  /** All pending bookings from today on (API total, not only this window). */
  protected readonly pendingTotal = signal(0);
  protected readonly loading = signal(true);
  protected readonly error = signal<unknown>(null);
  /** hotel-time stamp of the last refresh, for relative times */
  protected readonly now = signal(this.stamp());

  /** Stays that hold a room and touch today. */
  protected readonly todays = computed(() =>
    this.window().filter((b) => HOLDS_ROOM.includes(b.status) && b.check_in <= this.today && b.check_out >= this.today),
  );
  /** Still to check in today. */
  protected readonly arrivals = computed(() =>
    this.todays().filter((b) => b.check_in === this.today && (b.status === 'pending' || b.status === 'confirmed')),
  );
  protected readonly arrivedToday = computed(() =>
    this.todays().filter((b) => b.check_in === this.today && (b.status === 'checked_in' || b.status === 'checked_out')),
  );
  /** Still to check out today. */
  protected readonly departures = computed(() =>
    this.todays().filter((b) => b.check_out === this.today && b.status === 'checked_in'),
  );
  protected readonly departedToday = computed(() =>
    this.todays().filter((b) => b.check_out === this.today && b.status === 'checked_out'),
  );
  /** Arrival date passed and still not checked in: check in or mark no-show. */
  protected readonly overdue = computed(() =>
    this.window().filter((b) => b.check_in < this.today && b.check_out > this.today && (b.status === 'pending' || b.status === 'confirmed')),
  );
  /** Guest reviews: the hotel's rating and how many still need a reply (staff, when reviews are on). */
  private readonly rating = signal<{ avg: number | null; count: number } | null>(null);
  private readonly awaitingReply = signal(0);
  protected readonly reviewsOn = this.tenant.reviewsEnabled;
  protected readonly needsAction = computed(() => this.pendingTotal() + this.overdue().length + this.awaitingReply());

  /** Next arrival after today, shown when today's list is empty. */
  protected readonly nextArrival = computed(
    () =>
      this.window()
        .filter((b) => b.check_in > this.today && (b.status === 'pending' || b.status === 'confirmed'))
        .sort((a, b) => a.check_in.localeCompare(b.check_in))[0] ?? null,
  );
  /** Next departure after today, shown when today's list is empty. */
  protected readonly nextDeparture = computed(
    () =>
      this.window()
        .filter((b) => b.check_out > this.today && b.status === 'checked_in')
        .sort((a, b) => a.check_out.localeCompare(b.check_out))[0] ?? null,
  );

  /** Stays on the next-7-days timeline. */
  protected readonly ahead = computed(() => this.window().filter((b) => b.check_out > this.today));

  /** Sellable rooms (not in maintenance). */
  private readonly sellable = computed(() => this.rooms().filter((r) => r.status === 'available').length);

  /** Occupancy % per night, oldest first, ending tonight. */
  private readonly occupancyHistory = computed(() => {
    const sellable = this.sellable();
    return Array.from({ length: HISTORY_DAYS }, (_, i) => {
      const night = addDaysIso(this.today, i - HISTORY_DAYS + 1);
      const booked = new Set<number>();
      for (const b of this.window()) {
        if (HOLDS_ROOM.includes(b.status) && b.check_in <= night && b.check_out > night) {
          // a past night only counts stays that really happened
          if (night < this.today && b.status !== 'checked_in' && b.status !== 'checked_out') continue;
          b.rooms.forEach((r) => booked.add(r.room_id));
        }
      }
      return { booked: booked.size, percent: sellable ? Math.round((booked.size / sellable) * 100) : 0 };
    });
  });
  protected readonly occupancy = computed(() => this.occupancyHistory()[HISTORY_DAYS - 1]);

  /** Net revenue per day, oldest first, ending today. */
  private readonly revenueHistory = computed(() => {
    const byDay = new Map<string, number>();
    for (const p of this.report()?.items ?? []) {
      const day = p.paid_at.slice(0, 10);
      byDay.set(day, (byDay.get(day) ?? 0) + signedAmount(p));
    }
    return Array.from({ length: HISTORY_DAYS }, (_, i) => byDay.get(addDaysIso(this.today, i - HISTORY_DAYS + 1)) ?? 0);
  });
  private readonly paymentsToday = computed(() => (this.report()?.items ?? []).filter((p) => p.paid_at.startsWith(this.today)));

  protected readonly kpis = computed<Kpi[]>(() => {
    const kpis: Kpi[] = [];
    if (this.isStaff) {
      const occ = this.occupancy();
      const history = this.occupancyHistory().map((h) => h.percent);
      const arrivalsTotal = this.arrivals().length + this.arrivedToday().length;
      kpis.push(
        {
          label: 'Occupancy tonight',
          value: occ.percent,
          format: (n) => `${Math.round(n)}%`,
          detail: `${occ.booked} of ${this.sellable()} rooms`,
          sparkline: history,
          trend: pointsAgainstAverage(history, 'vs previous 6 nights'),
          icon: 'bed',
          link: '/rooms',
        },
        {
          label: 'Arrivals today',
          value: arrivalsTotal,
          detail: `${this.arrivedToday().length} of ${arrivalsTotal} checked in`,
          progress: arrivalsTotal ? this.arrivedToday().length / arrivalsTotal : 0,
          icon: 'arrowIn',
          link: '/bookings',
        },
      );
    }
    if (this.isFinance && this.report()) {
      const history = this.revenueHistory();
      const n = this.paymentsToday().length;
      kpis.push({
        label: 'Revenue today',
        value: history[HISTORY_DAYS - 1],
        format: (v) => this.money(v),
        detail: `${n} payment${n === 1 ? '' : 's'} today`,
        sparkline: history,
        trend: trendAgainstAverage(history, 'vs previous 6 days'),
        icon: 'wallet',
        link: '/payments',
      });
    } else if (this.isStaff) {
      // front desk has no access to payments: show departures instead
      const total = this.departures().length + this.departedToday().length;
      kpis.push({
        label: 'Departures today',
        value: total,
        detail: `${this.departedToday().length} of ${total} checked out`,
        progress: total ? this.departedToday().length / total : 0,
        icon: 'arrowOut',
        link: '/bookings',
      });
    }
    if (this.isStaff) {
      const overdue = this.overdue().length;
      const replies = this.awaitingReply();
      const bookingTasks = this.pendingTotal() + overdue;
      const parts = [`${this.pendingTotal()} to confirm`, `${overdue} overdue arrival${overdue === 1 ? '' : 's'}`];
      if (replies) parts.push(`${replies} review${replies === 1 ? '' : 's'} awaiting reply`);
      kpis.push({
        label: 'Needs action',
        value: this.needsAction(),
        detail: this.needsAction() ? parts.join(' · ') : 'All caught up',
        icon: 'clock',
        // only reviews left: go straight to them
        link: !bookingTasks && replies ? '/reviews' : '/bookings',
        alert: this.needsAction() > 0,
      });
      const rating = this.rating();
      if (rating) {
        kpis.push({
          label: 'Guest rating',
          value: rating.avg ?? 0,
          format: (n) => (rating.count ? n.toFixed(1) + ' ★' : '—'),
          detail: rating.count ? `from ${rating.count} review${rating.count === 1 ? '' : 's'}` : 'No reviews yet',
          icon: 'star',
          link: '/reviews',
        });
      }
    }
    return kpis;
  });

  /** One compact line next to the greeting. */
  protected readonly summary = computed(() => {
    if (this.loading()) return '';
    if (this.isStaff) {
      const n = this.needsAction();
      return `${this.occupancy().percent}% occupied tonight · ${n ? `${n} task${n === 1 ? '' : 's'} need${n === 1 ? 's' : ''} you` : 'nothing needs you'}`;
    }
    if (this.isGuest) {
      const n = this.upcoming().length;
      return n ? `${n} upcoming stay${n === 1 ? '' : 's'}` : 'no upcoming stays';
    }
    const n = this.paymentsToday().length;
    return `${n} payment${n === 1 ? '' : 's'} today`;
  });

  /** Recent check-ins, status changes, new bookings and payments, newest first. */
  protected readonly activity = computed<Activity[]>(() => {
    const items: Activity[] = [];
    const since = addDaysIso(this.today, -1);
    for (const b of this.window()) {
      const who = b.guest_name ?? `Booking #${b.id}`;
      const rooms = b.rooms.map((r) => r.room_number).join(', ');
      if (b.updated_at.slice(0, 10) >= since && b.updated_at !== b.created_at) {
        const event = STATUS_EVENTS[b.status];
        items.push({ key: `s${b.id}`, at: b.updated_at, icon: event.icon, text: event.text(who, rooms, b.id), bookingId: b.id });
      } else if (b.created_at.slice(0, 10) >= since) {
        items.push({ key: `n${b.id}`, at: b.created_at, icon: 'plus', text: `New booking #${b.id} for ${who}`, bookingId: b.id });
      }
    }
    for (const p of this.report()?.items ?? []) {
      if (p.paid_at.slice(0, 10) < since) continue;
      const refund = p.type === 'refund';
      items.push({
        key: `p${p.id}`,
        at: p.paid_at,
        icon: 'wallet',
        text: `${refund ? 'Refund' : 'Payment'} of ${this.money(Number(p.amount))} on booking #${p.booking_id}`,
        bookingId: p.booking_id,
      });
    }
    return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, FEED_SIZE);
  });

  constructor() {
    // reviews data, once the hotel (and its feature switches) has loaded
    effect(() => {
      const hotelId = this.tenant.hotel()?.id;
      if (this.isStaff && hotelId && this.reviewsOn()) untracked(() => this.loadReviews(hotelId));
    });
  }

  private loadReviews(hotelId: number): void {
    this.reviewsApi.summary(hotelId).subscribe({
      next: (s) => this.rating.set({ avg: s.rating_avg === null ? null : Number(s.rating_avg), count: s.rating_count }),
      error: () => this.rating.set(null),
    });
    this.reviewsApi.hotelList({ per_page: 1 }).subscribe({
      next: (res) => this.awaitingReply.set(res.awaiting_reply),
      error: () => this.awaitingReply.set(0),
    });
  }

  ngOnInit(): void {
    this.load();
    // live: refresh quietly every 30 s while the tab is visible
    interval(POLL_MS)
      .pipe(
        filter(() => document.visibilityState === 'visible' && !this.loading()),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.load(true));
  }

  /** Loads every panel; `quiet` keeps the current data on screen while refreshing. */
  protected load(quiet = false): void {
    if (!quiet) {
      this.loading.set(true);
      this.error.set(null);
    }
    const none = of(null);
    forkJoin({
      window: this.isStaff
        ? this.bookings.listAll({ from: addDaysIso(this.today, -HISTORY_DAYS), to: addDaysIso(this.today, AHEAD_DAYS) })
        : none,
      pending: this.isStaff ? this.bookings.list({ status: 'pending', from: this.today, per_page: 1 }) : none,
      rooms: this.isStaff ? this.roomsApi.rooms() : none,
      upcoming: this.isGuest ? this.bookings.list({ from: this.today, per_page: 5 }) : none,
      report: this.isFinance ? this.payments.report(addDaysIso(this.today, 1 - HISTORY_DAYS), this.today) : none,
    } satisfies Record<string, Observable<unknown>>).subscribe({
      next: (r) => {
        if (r.window) this.window.set(r.window);
        if (r.pending) this.pendingTotal.set(r.pending.pagination.total);
        if (r.rooms) this.rooms.set(r.rooms);
        if (r.upcoming) {
          this.upcoming.set(
            r.upcoming.items.filter((b) => b.status !== 'cancelled' && b.status !== 'no_show' && b.status !== 'checked_out').reverse(),
          );
        }
        if (r.report) this.report.set(r.report);
        this.now.set(this.stamp());
        this.error.set(null);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        // a failed quiet refresh keeps the data already shown
        if (!quiet) this.error.set(err);
        this.loading.set(false);
      },
    });
  }

  protected openRoom(tile: RoomTile): void {
    const state = tile.state === 'blocked' ? statusLabel(tile.room.status) : stateLabel(tile.state);
    openRoomDrawer(this.dialogs, { room: tile.room, booking: tile.booking, state }).subscribe(() => this.load(true));
  }

  protected openBooking(id: number): void {
    this.drawers.open('booking', id).subscribe(() => this.load(true));
  }

  protected ago(stamp: string): string {
    return relativeStamp(stamp, this.now());
  }

  protected roomNumbers(b: Booking): string {
    return b.rooms.map((r) => r.room_number).join(', ');
  }

  private stamp(): string {
    return localStamp(new Date(), this.tenant.timeZone());
  }

  private money(n: number): string {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: this.tenant.currency(),
      currencyDisplay: 'narrowSymbol',
      maximumFractionDigits: 0,
    }).format(n);
  }
}

const STATUS_EVENTS: Record<Booking['status'], { icon: IconName; text: (who: string, rooms: string, id: number) => string }> = {
  pending: { icon: 'clock', text: (who, _r, id) => `Booking #${id} for ${who} updated` },
  confirmed: { icon: 'calendar', text: (who, _r, id) => `Booking #${id} for ${who} confirmed` },
  checked_in: { icon: 'arrowIn', text: (who, rooms) => `${who} checked in${rooms ? ' to room ' + rooms : ''}` },
  checked_out: { icon: 'arrowOut', text: (who, rooms) => `${who} checked out${rooms ? ' of room ' + rooms : ''}` },
  cancelled: { icon: 'close', text: (who, _r, id) => `Booking #${id} for ${who} cancelled` },
  no_show: { icon: 'close', text: (who, _r, id) => `${who} marked no-show (#${id})` },
};

function stateLabel(state: RoomTile['state']): string {
  return { occupied: 'Occupied', departing: 'Departing', arriving: 'Arriving', available: 'Free', blocked: 'Blocked' }[state];
}

function signedAmount(p: Payment): number {
  return p.type === 'refund' ? -Number(p.amount) : Number(p.amount);
}

/** Days before today that need activity before a % trend means anything. */
const MIN_BASELINE_DAYS = 3;

/**
 * Last value against the average of the ones before it. Null when the
 * baseline is too thin (fewer than MIN_BASELINE_DAYS days with any value):
 * one small day would otherwise turn into "+7,100%".
 */
function trendAgainstAverage(values: number[], caption: string): KpiTrend | null {
  const before = values.slice(0, -1);
  if (before.filter((v) => v !== 0).length < MIN_BASELINE_DAYS) return null;
  const avg = before.reduce((s, v) => s + v, 0) / before.length;
  if (avg <= 0) return null;
  return { percent: Math.round(((values[values.length - 1] - avg) / avg) * 100), caption };
}

/** Occupancy is already a percentage: compare in percentage points, not percent of percent. */
function pointsAgainstAverage(values: number[], caption: string): KpiTrend | null {
  const before = values.slice(0, -1);
  if (!before.length) return null;
  const avg = before.reduce((s, v) => s + v, 0) / before.length;
  return { percent: Math.round(values[values.length - 1] - avg), unit: 'pts', caption };
}

function greetingFor(hour: number): string {
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}
