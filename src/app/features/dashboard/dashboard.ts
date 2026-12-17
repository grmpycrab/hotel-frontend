import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { afterFirstPaint, Entrance } from '../../shared/motion';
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
import { Avatar, Button, Dialogs, EmptyState, ErrorState, Fab, KpiCard, PageHeader, PreviewLock, KpiTrend, LiveDot, StarDisplay, StatusPill, statusLabel } from '../../shared/ui';
import { displayName } from '../../shared/pipes/display-name.pipe';
import { plural } from '../../core/utils/plural';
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
  /** e.g. { chip: 'pending' }: open the list already filtered */
  linkParams?: Record<string, string>;
  progress?: number;
  sparkline?: number[];
  trend?: KpiTrend | null;
  /** highlighted: something needs the user */
  alert?: boolean;
}

/** One task group on the Needs action card. */
interface Task {
  count: number;
  text: string;
  link: string;
  params?: Record<string, string>;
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
    MoneyPipe,
    Fab,
    PageHeader,
    PreviewLock,
    StarDisplay,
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
    StatusPill,
    BookingTimeline,
    DetailLink,
    RoomBoard,
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
  host: { '[class.entering]': 'entrance' },
})
export class Dashboard implements OnInit {
  /** the hotel's currency, passed to the pure money pipe */
  protected readonly currency = inject(TenantService).currency;
  /** first visit this session: cards fade up and numbers count up (once) */
  protected readonly entrance = inject(Entrance).first('dashboard');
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
  /** front desk alone: today's operations, no trends */
  protected readonly isFrontDesk = this.auth.hasRole('front_desk');

  /** the hotel's date, not the browser's */
  protected readonly today = this.tenant.today();
  protected readonly greeting = greetingFor(new Date().getHours());
  /**
   * The signed-in person's first name. Shared role logins are often named
   * after the hotel ("Seaside Admin" at Seaside Grand): greet those without
   * a name rather than as "Seaside".
   */
  protected readonly firstName = computed(() => {
    // a preview is the super admin looking, not the role's person
    if (this.user()?.previewing) return '';
    const first = displayName(this.user()?.name ?? '').split(' ')[0];
    const hotelWord = (this.tenant.hotel()?.name ?? '').split(' ')[0].toLowerCase();
    return first && first.toLowerCase() !== hotelWord ? first : '';
  });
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
  /** undefined: still loading (the row keeps its place, no jump); null: failed (row hidden) */
  private readonly rating = signal<{ avg: number | null; count: number } | null | undefined>(undefined);
  private readonly awaitingReply = signal(0);
  protected readonly reviewsOn = this.tenant.reviewsEnabled;
  /** hotel admin: the public page has no payment method saved */
  protected readonly noPaymentMethods = computed(
    () => this.auth.hasRole('hotel_admin') && !!this.tenant.hotel()?.payment_methods_missing,
  );
  /** sizes the room board's skeleton */
  protected readonly roomCount = computed(() => this.tenant.hotel()?.room_count);
  /** the 7-day timeline renders a frame after the data, so its arrival isn't one long frame */
  protected readonly timelineReady = afterFirstPaint(() => !this.loading());
  private readonly pendingTotal = computed(() => this.counts()?.pending_total ?? 0);
  private readonly overdue = computed(() => this.counts()?.overdue ?? 0);
  /** checked out while still owing (hotel admin, accounting: from the money block) */
  private readonly unpaidCheckouts = computed(() => this.data()?.money?.unpaid_checkouts ?? { bookings: 0, amount: '0.00' });
  protected readonly needsAction = computed(
    () => this.pendingTotal() + this.overdue() + this.awaitingReply() + this.unpaidCheckouts().bookings,
  );
  /** today's departures that still owe money (front desk collects before check-out) */
  protected readonly departuresOwing = computed(() => this.departures().filter((b) => Number(b.balance_due ?? 0) > 0).length);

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
        // front desk: who is in the building; admin: the occupancy trend
        this.isFrontDesk
          ? {
              label: 'In house',
              // checked-in bookings: the same number as the In-house chip it opens
              value: this.stays().filter((s) => s.status === 'checked_in').length,
              detail: `${occ.percent}% of ${c?.sellable_rooms ?? 0} rooms occupied tonight`,
              icon: 'bed',
              link: '/bookings',
              linkParams: { chip: 'in_house' },
            }
          : {
              label: 'Occupancy tonight',
              value: occ.percent,
              format: (n) => `${Math.round(n)}%`,
              detail: `${occ.booked} of ${c?.sellable_rooms ?? 0} rooms`,
              sparkline: history,
              trend: occupancyTrend(history),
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
          linkParams: { chip: 'arriving' },
        },
      );
    }
    // the API always sends revenue and money to finance roles, so the cards are
    // known before the data arrives and their skeletons stand in their places
    if (this.isFinance) {
      const history = this.revenueHistory();
      const n = this.paymentsToday();
      kpis.push({
        label: 'Revenue today',
        value: history.at(-1) ?? 0,
        format: (v) => this.money(v),
        detail: `${n} payment${n === 1 ? '' : 's'} today`,
        sparkline: history,
        trend: revenueTrend(history, (v) => this.money(v)),
        icon: 'wallet',
        link: '/payments',
      });
    }
    // accounting: the money picture (hotel admin sees the overview instead)
    const m = this.data()?.money ?? NO_MONEY;
    if (this.isAccounting) {
      const refunded = Number(m.week.refunded);
      kpis.push(
        {
          label: 'This week',
          value: Number(m.week.net),
          format: (v) => this.money(v),
          detail: `${plural(m.week.payments, 'payment')} since Monday`,
          icon: 'calendar',
          link: '/payments',
        },
        {
          label: 'Outstanding',
          value: Number(m.outstanding.amount),
          format: (v) => this.money(v),
          detail: m.outstanding.bookings ? `owed on ${plural(m.outstanding.bookings, 'booking')}` : 'Nothing owed',
          icon: 'clock',
          link: '/payments',
        },
        {
          label: 'Refunds this week',
          value: refunded,
          format: (v) => this.money(v),
          detail: refunded ? `of ${this.money(Number(m.week.received))} received` : 'No refunds',
          icon: 'arrowOut',
          link: '/payments',
        },
      );
    }
    if (this.isStaff && !this.isFinance) {
      // front desk has no access to payments: show departures instead
      const departed = this.counts()?.departures_done ?? 0;
      const total = (this.counts()?.departures_pending ?? 0) + departed;
      const owing = this.departuresOwing();
      kpis.push({
        label: 'Departures today',
        value: total,
        detail: `${departed} of ${total} checked out` + (owing ? ` · ${owing} with balance due` : ''),
        progress: total ? departed / total : 0,
        icon: 'arrowOut',
        link: '/bookings',
        linkParams: { chip: 'departing' },
      });
    }
    if (this.isStaff || this.isAccounting) {
      const tasks = this.tasks();
      const first = tasks[0];
      kpis.push({
        label: 'Needs action',
        value: this.needsAction(),
        // zero parts left out: "4 to confirm", not "4 to confirm · 0 overdue arrivals"
        detail: tasks.length ? tasks.map((t) => t.text).join(' · ') : 'All caught up',
        icon: 'clock',
        // the first task's list, already filtered
        link: first?.link ?? '/bookings',
        linkParams: first?.params,
        alert: tasks.length > 0,
      });
    }
    // urgency order: needs action → today's operations → trends. Fixed, so the
    // skeleton cards are already in place: a card that moved when the data
    // arrived would shift the row ("All caught up" stays first, unhighlighted)
    const rank = (k: Kpi) => (k.label === 'Needs action' ? 0 : (KPI_ORDER[k.label] ?? 5));
    return kpis.sort((a, b) => rank(a) - rank(b));
  });

  /** What needs staff, in order, only the parts that aren't zero. */
  protected readonly tasks = computed<Task[]>(() => {
    const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
    const tasks: Task[] = [
      { count: this.pendingTotal(), text: `${this.pendingTotal()} to confirm`, link: '/bookings', params: { chip: 'pending' } },
      { count: this.overdue(), text: plural(this.overdue(), 'overdue arrival', 'overdue arrivals'), link: '/bookings', params: { chip: 'overdue' } },
      { count: this.awaitingReply(), text: plural(this.awaitingReply(), 'review awaiting reply', 'reviews awaiting reply'), link: '/reviews' },
      {
        count: this.unpaidCheckouts().bookings,
        text: `${plural(this.unpaidCheckouts().bookings, 'unpaid checkout', 'unpaid checkouts')} · ${this.money(Number(this.unpaidCheckouts().amount))}`,
        link: '/outstanding',
      },
    ];
    return tasks.filter((t) => t.count > 0);
  });

  /** Guest rating, as one compact row under the KPI cards (staff, reviews on). */
  protected readonly guestRating = this.rating.asReadonly();

  /** The subtitle under the greeting (staff: plus the tasks link, in the template). */
  protected readonly summary = computed(() => {
    if (this.loading()) return '';
    if (this.isStaff) return `${this.occupancy().percent}% occupied tonight`;
    if (this.isGuest) {
      const n = this.upcoming().length;
      return n ? `${n} upcoming stay${n === 1 ? '' : 's'}` : 'No upcoming stays';
    }
    const n = this.paymentsToday();
    return `${n} payment${n === 1 ? '' : 's'} today`;
  });
  /** "4 tasks need you": opens the first task's filtered list */
  protected readonly tasksText = computed(() => {
    const n = this.needsAction();
    return n ? `${n} task${n === 1 ? '' : 's'} need${n === 1 ? 's' : ''} you` : 'Nothing needs you';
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

/** today's operations before trends (see kpis) */
const KPI_ORDER: Record<string, number> = {
  'Arrivals today': 1,
  'Departures today': 2,
  'In house': 3,
  'Occupancy tonight': 3,
  'Revenue today': 4,
  'This week': 5,
  Outstanding: 6,
  'Refunds this week': 7,
};

/**
 * Last value against the average of the ones before it. Null when the
 * baseline is too thin (fewer than MIN_BASELINE_DAYS days with any value):
 * one small day would otherwise turn into "+7,100%".
 */
/** zeros for the accounting cards' skeletons, before the data arrives */
const NO_MONEY: NonNullable<DashboardData['money']> = {
  week: { from: '', received: '0', refunded: '0', net: '0', payments: 0 },
  outstanding: { bookings: 0, amount: '0' },
  unpaid_checkouts: { bookings: 0, amount: '0' },
};

/**
 * Today's revenue against the average of the days before it. Every trend
 * names its baseline: "Below the 6-day average of ₱40,717".
 */
function revenueTrend(values: number[], money: (n: number) => string): KpiTrend | null {
  const before = values.slice(0, -1);
  if (before.filter((v) => v !== 0).length < MIN_BASELINE_DAYS) return null;
  const avg = before.reduce((s, v) => s + v, 0) / before.length;
  if (avg <= 0) return null;
  const percent = Math.round(((values[values.length - 1] - avg) / avg) * 100);
  // within 5% reads as usual
  const change = Math.abs(percent) < 5 ? 0 : percent;
  return { percent: change, text: inWords(change, `${before.length}-day average`, money(Math.round(avg))) };
}

/** Tonight's occupancy against the nights before: "About usual · 11% 6-night average". */
function occupancyTrend(values: number[]): KpiTrend | null {
  const before = values.slice(0, -1);
  if (!before.length) return null;
  const avg = Math.round(before.reduce((s, v) => s + v, 0) / before.length);
  // within 2 points reads as usual
  const diff = values[values.length - 1] - avg;
  const change = Math.abs(diff) < 2 ? 0 : diff;
  return { percent: change, text: inWords(change, `${before.length}-night average`, `${avg}%`) };
}

/** "Above the 6-day average of ₱40,717" / "About usual · ₱40,717 6-day average" */
function inWords(change: number, baseline: string, value: string): string {
  if (change === 0) return `About usual · ${value} ${baseline}`;
  return `${change > 0 ? 'Above' : 'Below'} the ${baseline} of ${value}`;
}

function greetingFor(hour: number): string {
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}
