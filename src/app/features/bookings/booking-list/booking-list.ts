import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { facts, plural } from '../../../core/utils/plural';
import { Component, computed, effect, inject, input, OnInit, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { combineLatest, Observable, of } from 'rxjs';
import { map } from 'rxjs/operators';

import { Booking, Room, Stay } from '../../../core/models/api.models';
import { AuthService } from '../../../core/services/auth.service';
import { BookingAction, BookingCounts, BookingQuery, BookingsService } from '../../../core/services/bookings.service';
import { RoomsService } from '../../../core/services/rooms.service';
import { afterFirstPaint } from '../../../shared/motion';
import { TenantService } from '../../../core/services/tenant.service';
import { ReviewsService } from '../../../core/services/reviews.service';
import { addDaysIso, daysBetween } from '../../../core/utils/dates';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  FilterChip,
  FilterChips,
  friendlyError,
  MenuItem,
  OverflowMenu,
  PageHeader,
  PreviewLock,
  StatusPill,
  Table,
  TableCard,
  TableCell,
  TableColumn,
  TableRowActions,
  ToastService,
  Fab,
} from '../../../shared/ui';
import { DetailDrawers } from '../../details/detail-link';
import { ActionButton, BookingActions } from '../booking-actions';
import { BookingTimeline } from '../booking-timeline/booking-timeline';

type Chip = 'today' | 'arriving' | 'in_house' | 'departing' | 'pending' | 'overdue';
const CHIPS: readonly Chip[] = ['today', 'arriving', 'in_house', 'departing', 'pending', 'overdue'];

const PAGE_SIZE = 20;
const CALENDAR_DAYS = 14;

/**
 * Bookings as a list (filter chips, search, row actions; a row opens the
 * booking drawer) or, for staff, as a calendar of rooms × days.
 * Without a filter the list is upcoming stays, soonest check-in first, with
 * "Past and cancelled" (checked out, cancelled, no-show) in a muted section
 * below. Each row shows its next step and View; the rest (cancel, no-show)
 * sits in the "⋯" menu.
 */
@Component({
  selector: 'app-booking-list',
  imports: [
    Fab,
    MoneyPipe,
    DatePipe,
    NgTemplateOutlet,
    FormsModule,
    RouterLink,
    IconComponent,
    PageHeader,
    PreviewLock,
    Avatar,
    Button,
    EmptyState,
    ErrorState,
    FilterChips,
    StatusPill,
    Table,
    TableCell,
    TableRowActions,
    TableCard,
    OverflowMenu,
    BookingTimeline,
  ],
  templateUrl: './booking-list.html',
  styleUrl: './booking-list.scss',
})
export class BookingList implements OnInit {
  private readonly bookingsService = inject(BookingsService);
  private readonly roomsService = inject(RoomsService);
  private readonly actions = inject(BookingActions);
  private readonly drawers = inject(DetailDrawers);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly reviews = inject(ReviewsService);
  private readonly tenantService = inject(TenantService);
  /** sizes the calendar's loading skeleton */
  protected readonly roomCount = computed(() => this.tenantService.hotel()?.room_count);
  /** the past table (below the fold) renders a frame after the upcoming one */
  protected readonly pastReady = afterFirstPaint(() => !this.loading());
  /** guests: stays waiting for a review (0 hides the prompt) */
  protected readonly toRate = signal(0);
  // the hotel (and its reviews switch) may load after this page
  private readonly loadToRate = effect(() => {
    if (!this.isGuest || !this.tenantService.reviewsEnabled()) return;
    untracked(() => this.reviews.pending().subscribe({ next: (list) => this.toRate.set(list.length), error: () => undefined }));
  });

  protected readonly isGuest = this.auth.hasRole('guest');
  /** Mirrors the API rule: guest, front_desk and hotel_admin may book and cancel. */
  protected readonly canBook = this.auth.hasRole('guest', 'front_desk', 'hotel_admin');
  /** staff get the phone FAB; guests keep the header button */
  protected readonly isStaff = this.auth.hasRole('front_desk', 'hotel_admin');
  /** the calendar needs the room list, which only staff can read */
  protected readonly canSeeCalendar = this.auth.hasRole('front_desk', 'hotel_admin');
  protected readonly today = inject(TenantService).today();
  /** ?chip=pending (dashboard links) opens the list with that filter on */
  readonly chipParam = input<string | undefined>(undefined, { alias: 'chip' });

  /** chip counts from GET bookings/counts (null until loaded) */
  protected readonly counts = signal<BookingCounts | null>(null);
  /** staff: the day's numbers; guest: upcoming and past stays */
  protected readonly subtitle = computed(() => {
    if (this.isGuest) {
      const upcoming = this.total();
      return upcoming === null ? null : facts(plural(upcoming, 'upcoming stay'), plural(this.pastTotal(), 'past stay'));
    }
    const c = this.counts();
    if (!c) return null;
    return facts(plural(c.in_house, 'guest') + ' in house', c.arriving ? `${c.arriving} arriving today` : null, c.pending ? `${c.pending} to confirm` : null);
  });
  protected readonly chips = computed<FilterChip[]>(() => {
    const c = this.counts();
    // counts are null until they load: the chips show at once, their count slots kept
    const chip = (value: keyof BookingCounts, label: string): FilterChip => ({ value, label, count: c ? c[value] : null });
    return this.isGuest
      ? [chip('pending', 'Pending')]
      : [
          chip('today', 'Today'),
          chip('arriving', 'Arriving'),
          chip('in_house', 'In-house'),
          chip('departing', 'Departing'),
          chip('pending', 'Pending'),
          // always there, last, so nothing shifts when counts arrive; dimmed and
          // out of the tab order while nothing is overdue
          { ...chip('overdue', 'Overdue'), quiet: true },
        ];
  });

  protected readonly columns: TableColumn<Booking>[] = [
    { key: 'id', label: 'Booking', sortable: true, value: (b) => b.id },
    { key: 'guest', label: 'Guest', sortable: true, value: (b) => b.guest_name, skeleton: 'person' },
    { key: 'stay', label: 'Stay', sortable: true, value: (b) => b.check_in },
    { key: 'rooms', label: 'Rooms', value: (b) => roomNumbers(b) },
    { key: 'status', label: 'Status', sortable: true, value: (b) => b.status },
    { key: 'total', label: 'Total', align: 'end', sortable: true, value: (b) => Number(b.total_price) },
  ];

  protected readonly view = signal<'list' | 'calendar'>('list');
  protected readonly selected = signal<string[]>([]);
  protected readonly search = signal('');

  protected readonly bookings = signal<Booking[]>([]);
  protected readonly total = signal<number | null>(null);
  protected readonly page = signal(1);
  /** "Past and cancelled", only without a filter chip */
  protected readonly past = signal<Booking[]>([]);
  protected readonly pastTotal = signal(0);
  protected readonly pastPage = signal(1);
  protected readonly loading = signal(true);
  protected readonly error = signal<unknown>(null);
  protected readonly busyId = signal<number | null>(null);
  protected readonly highlight = signal<number[]>([]);

  /** calendar window */
  protected readonly calendarStart = signal(addDaysIso(this.today, -2));
  protected readonly calendarDays = CALENDAR_DAYS;
  protected readonly calendarEnd = computed(() => addDaysIso(this.calendarStart(), CALENDAR_DAYS - 1));
  protected readonly rooms = signal<Room[]>([]);
  protected readonly stays = signal<Stay[]>([]);

  private readonly chip = computed(() => (this.selected()[0] ?? null) as Chip | null);

  /** Search runs over the loaded rows: guest name or email, booking number, room number. */
  protected readonly visible = computed(() => this.searched(this.bookings()));
  protected readonly visiblePast = computed(() => (this.chip() ? [] : this.searched(this.past())));

  private searched(rows: Booking[]): Booking[] {
    const q = this.search().trim().toLowerCase().replace(/^#/, '');
    if (!q) return rows;
    return rows.filter(
      (b) =>
        String(b.id) === q ||
        (b.guest_name ?? '').toLowerCase().includes(q) ||
        (b.guest_email ?? '').toLowerCase().includes(q) ||
        b.rooms.some((r) => r.room_number.toLowerCase() === q),
    );
  }

  /** more pages exist than the ones searched */
  protected readonly searchIsPartial = computed(
    () => !!this.search().trim() && (this.total() ?? 0) + this.pastTotal() > this.bookings().length + this.past().length,
  );

  ngOnInit(): void {
    const chip = this.chipParam() as Chip | undefined;
    if (chip && CHIPS.includes(chip) && !(this.isGuest && chip !== 'pending')) this.selected.set([chip]);
    this.load();
  }

  protected setView(view: 'list' | 'calendar'): void {
    this.view.set(view);
    this.load();
  }

  protected onChips(selected: string[]): void {
    this.selected.set(selected);
    this.page.set(1);
    this.pastPage.set(1);
    this.load();
  }

  protected goTo(page: number): void {
    this.page.set(page);
    this.load();
  }

  protected goToPast(page: number): void {
    this.pastPage.set(page);
    this.bookingsService.list({ when: 'past', page, per_page: PAGE_SIZE }).subscribe({
      next: (p) => {
        this.past.set(p.items);
        this.pastTotal.set(p.pagination.total);
      },
      error: (err: unknown) => this.toast.error(friendlyError(err)),
    });
  }

  protected shiftCalendar(days: number): void {
    this.calendarStart.set(days === 0 ? addDaysIso(this.today, -2) : addDaysIso(this.calendarStart(), days));
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    const request = this.view() === 'calendar' ? this.loadCalendar() : this.loadList();
    request.subscribe({
      next: () => this.loading.set(false),
      error: (err: unknown) => {
        this.error.set(err);
        this.loading.set(false);
      },
    });
  }

  private loadList(): Observable<void> {
    const chip = this.chip();
    // every chip is filtered and paged by the API
    // soonest check-in first; "today" also lists today's check-outs, so it keeps every status
    const query: BookingQuery = { page: this.page(), per_page: PAGE_SIZE, when: chip === 'today' ? undefined : 'upcoming' };
    if (chip === 'today') query.in_house = this.today;
    if (chip === 'arriving') query.arriving = this.today;
    if (chip === 'departing') query.departing = this.today;
    if (chip === 'pending') query.status = 'pending';
    if (chip === 'in_house') query.status = 'checked_in';
    if (chip === 'overdue') query.overdue = this.today;
    const past = chip
      ? of(null)
      : this.bookingsService.list({ when: 'past', page: this.pastPage(), per_page: PAGE_SIZE });
    // counts refresh with the list, so they follow changes made here
    this.bookingsService.counts().subscribe({ next: (c) => this.counts.set(c), error: () => undefined });
    return combineLatest([this.bookingsService.list(query), past]).pipe(
      map(([page, pastPage]) => {
        this.bookings.set(page.items);
        this.total.set(page.pagination.total);
        this.past.set(pastPage?.items ?? []);
        this.pastTotal.set(pastPage?.pagination.total ?? 0);
      }),
    );
  }

  private loadCalendar(): Observable<void> {
    const from = this.calendarStart();
    const to = addDaysIso(from, CALENDAR_DAYS - 1);
    return combineLatest([
      this.rooms().length ? of(this.rooms()) : this.roomsService.rooms(),
      this.bookingsService.calendar(from, to),
    ]).pipe(
      map(([rooms, stays]) => {
        this.rooms.set(rooms);
        this.stays.set(stays);
      }),
    );
  }

  protected open(booking: Pick<Booking, 'id'>): void {
    this.drawers.open('booking', booking.id).subscribe(() => this.load());
  }

  /** the row's one next step (Check in, Check out, Confirm) */
  protected nextStep(booking: Booking): ActionButton | null {
    return this.actions.split(booking, this.today).next;
  }

  /** everything else for the "⋯" menu; cancel and no-show in red */
  protected moreActions(booking: Booking): MenuItem<BookingAction>[] {
    return this.actions.split(booking, this.today).more.map((a) => ({ key: a.action, label: a.label, danger: !!a.confirm }));
  }

  protected runKey(booking: Booking, action: BookingAction): void {
    const button = this.actions.find(booking, action);
    if (button) this.run(booking, button);
  }

  protected run(booking: Booking, button: ActionButton): void {
    this.busyId.set(booking.id);
    this.actions.run(booking, button).subscribe({
      next: (updated) => {
        // a booking that moved between upcoming and past shows in its new place on the next load
        const patch = (rows: Booking[]) => rows.map((b) => (b.id === updated.id ? { ...b, ...updated } : b));
        this.bookings.update(patch);
        this.past.update(patch);
        this.highlight.set([updated.id]);
      },
      error: (err: unknown) => {
        this.toast.error(friendlyError(err));
        this.busyId.set(null);
      },
      complete: () => this.busyId.set(null),
    });
  }

  /** what a departing (or departed) guest still owes; null when nothing (staff and finance only) */
  protected owes(b: Booking): number | null {
    if (this.isGuest || !['checked_in', 'checked_out'].includes(b.status)) return null;
    if (b.status === 'checked_in' && b.check_out > this.today) return null;
    const due = Number(b.balance_due ?? 0);
    return due > 0 ? due : null;
  }

  protected nights(b: Booking): number {
    return daysBetween(b.check_in, b.check_out);
  }

  protected roomNumbers = roomNumbers;

  /** one line: "L1012", or "2 rooms" (all numbers in the tooltip) */
  protected roomsShort(b: Booking): string {
    return b.rooms.length > 1 ? `${b.rooms.length} rooms` : roomNumbers(b);
  }

  protected readonly emptyMessage = computed(() => {
    switch (this.chip()) {
      case 'today':
        return 'No arrivals, stays or departures today.';
      case 'arriving':
        return 'No one else is arriving today.';
      case 'in_house':
        return 'No guests are checked in right now.';
      case 'departing':
        return 'No more check-outs today.';
      case 'pending':
        return 'Nothing is waiting for confirmation.';
      case 'overdue':
        return 'No overdue arrivals.';
      default:
        return this.isGuest ? 'Your stays will show up here.' : 'New reservations will show up here.';
    }
  });
}

function roomNumbers(b: Booking): string {
  return b.rooms.map((r) => r.room_number).join(', ');
}
