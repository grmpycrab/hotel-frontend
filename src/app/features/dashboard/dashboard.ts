import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { combineLatest, filter, interval, Observable, of } from 'rxjs';

import { Booking, DashboardData, Room, Stay } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { BookingsService } from '../../core/services/bookings.service';
import { DashboardService } from '../../core/services/dashboard.service';
import { ReviewsService } from '../../core/services/reviews.service';
import { TenantService } from '../../core/services/tenant.service';
import { localStamp, relativeStamp } from '../../core/utils/dates';
import { IconComponent, IconName } from '../../shared/components/icon/icon.component';
import { RecordPaymentPicker } from '../payments/record-payment-picker';
import { Avatar, Button, Dialogs, EmptyState, ErrorState, Fab, KpiCard, PreviewLock, KpiTrend, LiveDot, Skeleton, StatusPill, statusLabel } from '../../shared/ui';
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
  tone?: 'rating';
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
/** Days ahead on the timeline (today included); the API sends stays this far. */
const AHEAD_DAYS = 7;
const POLL_MS = 30_000;

/**
 * Home screen. Answers: what is happening now, what needs me, what is next.
 * Staff (front desk / admin): occupancy, arrivals, needs action, room board,
 * activity and the next 7 days. Accounting: revenue and payments.
 * Guest: their upcoming stays. Staff and finance data comes from
 * GET /dashboard (counts and totals computed in SQL), guests' from their
 * bookings; refreshed every 30 seconds.
 */
@Component({
  selector: 'app-dashboard',
  imports: [
    Fab,
    PreviewLock,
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
  private readonly dashboardApi = inject(DashboardService);
  private readonly tenant = inject(TenantService);
  private readonly reviewsApi = inject(ReviewsService);
  private readonly dialogs = inject(Dialogs);
  private readonly drawers = inject(DetailDrawers);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly user = this.auth.user;
  protected readonly isStaff = this.auth.hasRole('front_desk', 'hotel_admin');
  protected readonly isFinance = this.auth.hasRole('accounting', 'hotel_admin');
  protected readonly isGuest = this.auth.hasRole('guest');
  /** accounting alone: its primary action is recording a payment */
  protected readonly isAccounting = this.auth.hasRole('accounting') && !this.isStaff;

  /** the hotel's date, not the browser's */
  protected readonly today = this.tenant.today();
  protected readonly greeting = greetingFor(new Date().getHours());
  protected readonly firstName = computed(() => (this.user()?.name ?? '').split(' ')[0]);
  protected readonly aheadDays = AHEAD_DAYS;
  protected readonly plain = (n: number) => String(Math.round(n));

  /** GET /dashboard (staff and finance). */
  private readonly data = signal<DashboardData | null>(null);
  /** Stays touching today .. 7 days ahead (staff). */
  private readonly stays = computed<Stay[]>(() => this.data()?.stays ?? []);
  protected readonly rooms = computed<Room[]>(() => this.data()?.rooms ?? []);
  protected readonly upcoming = signal<Booking[]>([]);
  private readonly counts = computed(() => this.data()?.counts ?? null);
  protected readonly loading = signal(true);
  protected readonly error = signal<unknown>(null);
  /** hotel-time stamp of the last refresh, for relative times */
  protected readonly now = signal(this.stamp());

  /** Stays that hold a room and touch today (room board). */
  protected readonly todays = computed(() =>
    this.stays().filter((b) => HOLDS_ROOM.includes(b.status) && b.check_in <= this.today && b.check_out >= this.today),
  );
  /** Still to check in today (list). */
  protected readonly arrivals = computed(() =>
    this.todays().filter((b) => b.check_in === this.today && (b.status === 'pending' || b.status === 'confirmed')),
  );
  /** Still to check out today (list). */
  protected readonly departures = computed(() =>
    this.todays().filter((b) => b.check_out === this.today && b.status === 'checked_in'),
  );
  /** Guest reviews: the hotel's rating and how many still need a reply (staff, when reviews are on). */
  private readonly rating = signal<{ avg: number | null; count: number } | null>(null);
  private readonly awaitingReply = signal(0);
  protected readonly reviewsOn = this.tenant.reviewsEnabled;
  private readonly pendingTotal = computed(() => this.counts()?.pending_total ?? 0);
  private readonly overdue = computed(() => this.counts()?.overdue ?? 0);
  protected readonly needsAction = computed(() => this.pendingTotal() + this.overdue() + this.awaitingReply());

  /** Next arrival after today, shown when today's list is empty. */
  protected readonly nextArrival = computed(
    () =>
      this.stays()
        .filter((b) => b.check_in > this.today && (b.status === 'pending' || b.status === 'confirmed'))
        .sort((a, b) => a.check_in.localeCompare(b.check_in))[0] ?? null,
  );
  /** Next departure after today, shown when today's list is empty. */
  protected readonly nextDeparture = computed(
    () =>
      this.stays()
        .filter((b) => b.check_out > this.today && b.status === 'checked_in')
        .sort((a, b) => a.check_out.localeCompare(b.check_out))[0] ?? null,
  );

  /** Stays on the next-7-days timeline. */
  protected readonly ahead = computed(() => this.stays().filter((b) => b.check_out > this.today));

  /** Occupancy % per night, oldest first, ending tonight (booked rooms counted in SQL). */
  private readonly occupancyHistory = computed(() => {
    const sellable = this.counts()?.sellable_rooms ?? 0;
    return (this.data()?.occupancy ?? []).map(({ booked }) => ({
      booked,
      percent: sellable ? Math.round((booked / sellable) * 100) : 0,
    }));
  });
  protected readonly occupancy = computed(() => this.occupancyHistory().at(-1) ?? { booked: 0, percent: 0 });

  /** Net revenue per day, oldest first, ending today (summed in SQL). */
  private readonly revenueHistory = computed(() => (this.data()?.revenue?.days ?? []).map((d) => Number(d.net)));
  private readonly paymentsToday = computed(() => this.data()?.revenue?.payments_today ?? 0);

  protected readonly kpis = computed<Kpi[]>(() => {
    const kpis: Kpi[] = [];
    if (this.isStaff) {
      const occ = this.occupancy();
      const history = this.occupancyHistory().map((h) => h.percent);
      const c = this.counts();
      const arrivedToday = c?.arrivals_done ?? 0;
      const arrivalsTotal = (c?.arrivals_pending ?? 0) + arrivedToday;
      kpis.push(
        {
          label: 'Occupancy tonight',
          value: occ.percent,
          format: (n) => `${Math.round(n)}%`,
          detail: `${occ.booked} of ${c?.sellable_rooms ?? 0} rooms`,
          sparkline: history,
          trend: pointsAgainstAverage(history, 'vs previous 6 nights'),
          icon: 'bed',
          link: '/rooms',
        },
        {
          label: 'Arrivals today',
          value: arrivalsTotal,
          detail: `${arrivedToday} of ${arrivalsTotal} checked in`,
          progress: arrivalsTotal ? arrivedToday / arrivalsTotal : 0,
          icon: 'arrowIn',
          link: '/bookings',
        },
      );
    }
    if (this.isFinance && this.data()?.revenue) {
      const history = this.revenueHistory();
      const n = this.paymentsToday();
      kpis.push({
        label: 'Revenue today',
        value: history.at(-1) ?? 0,
        format: (v) => this.money(v),
        detail: `${n} payment${n === 1 ? '' : 's'} today`,
        sparkline: history,
        trend: trendAgainstAverage(history, 'vs previous 6 days'),
        icon: 'wallet',
        link: '/payments',
      });
    } else if (this.isStaff) {
      // front desk has no access to payments: show departures instead
      const departed = this.counts()?.departures_done ?? 0;
      const total = (this.counts()?.departures_pending ?? 0) + departed;
      kpis.push({
        label: 'Departures today',
        value: total,
        detail: `${departed} of ${total} checked out`,
        progress: total ? departed / total : 0,
        icon: 'arrowOut',
        link: '/bookings',
      });
    }
    if (this.isStaff) {
      const overdue = this.overdue();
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
          format: (n) => (rating.count ? n.toFixed(1) + ' / 5' : '—'),
          detail: rating.count ? `from ${rating.count} review${rating.count === 1 ? '' : 's'}` : 'No reviews yet',
          icon: 'star',
          tone: 'rating',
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
    const n = this.paymentsToday();
    return `${n} payment${n === 1 ? '' : 's'} today`;
  });

  /** Recent check-ins, status changes, new bookings and payments, newest first (picked in SQL). */
  protected readonly activity = computed<Activity[]>(() =>
    (this.data()?.activity ?? []).map((a): Activity => {
      if ('payment_id' in a) {
        return {
          key: `p${a.payment_id}`,
          at: a.at,
          icon: 'wallet',
          text: `${a.kind === 'refund' ? 'Refund' : 'Payment'} of ${this.money(Number(a.amount))} on booking #${a.booking_id}`,
          bookingId: a.booking_id,
        };
      }
      const who = a.guest_name || `Booking #${a.booking_id}`;
      if (a.kind === 'new') {
        return { key: `n${a.booking_id}`, at: a.at, icon: 'plus', text: `New booking #${a.booking_id} for ${who}`, bookingId: a.booking_id };
      }
      const event = STATUS_EVENTS[a.status];
      return { key: `s${a.booking_id}`, at: a.at, icon: event.icon, text: event.text(who, a.room_numbers, a.booking_id), bookingId: a.booking_id };
    }),
  );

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
  /** pick the booking, then record on its payment form */
  protected recordPayment(): void {
    this.dialogs.drawer(RecordPaymentPicker);
  }

  protected load(quiet = false): void {
    if (!quiet) {
      this.loading.set(true);
      this.error.set(null);
    }
    const none = of(null);
    // combineLatest, not forkJoin: a cached copy shows at once, then the fresh one
    combineLatest({
      data: this.isStaff || this.isFinance ? this.dashboardApi.get() : none,
      upcoming: this.isGuest ? this.bookings.list({ from: this.today, per_page: 5 }) : none,
    } satisfies Record<string, Observable<unknown>>).subscribe({
      next: (r) => {
        if (r.data) this.data.set(r.data);
        if (r.upcoming) {
          this.upcoming.set(
            r.upcoming.items.filter((b) => b.status !== 'cancelled' && b.status !== 'no_show' && b.status !== 'checked_out').reverse(),
          );
        }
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

  protected roomNumbers(b: Stay): string {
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
