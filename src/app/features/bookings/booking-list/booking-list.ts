import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin, Observable, of } from 'rxjs';
import { map } from 'rxjs/operators';

import { Booking, Room } from '../../../core/models/api.models';
import { AuthService } from '../../../core/services/auth.service';
import { BookingQuery, BookingsService } from '../../../core/services/bookings.service';
import { RoomsService } from '../../../core/services/rooms.service';
import { TenantService } from '../../../core/services/tenant.service';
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
  PageHeader,
  PreviewLock,
  Skeleton,
  StatusPill,
  Table,
  TableCell,
  TableColumn,
  TableRowActions,
  ToastService,
} from '../../../shared/ui';
import { DetailDrawers } from '../../details/detail-drawer';
import { ActionButton, BookingActions } from '../booking-actions';
import { BookingTimeline } from '../booking-timeline/booking-timeline';

type Chip = 'today' | 'arriving' | 'in_house' | 'departing' | 'pending';

const PAGE_SIZE = 20;
const CALENDAR_DAYS = 14;

/**
 * Bookings as a list (filter chips, search, row actions; a row opens the
 * booking drawer) or, for staff, as a calendar of rooms × days.
 */
@Component({
  selector: 'app-booking-list',
  imports: [
    MoneyPipe,
    DatePipe,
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
    Skeleton,
    StatusPill,
    Table,
    TableCell,
    TableRowActions,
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

  protected readonly isGuest = this.auth.hasRole('guest');
  /** Mirrors the API rule: guest, front_desk and hotel_admin may book and cancel. */
  protected readonly canBook = this.auth.hasRole('guest', 'front_desk', 'hotel_admin');
  /** the calendar needs the room list, which only staff can read */
  protected readonly canSeeCalendar = this.auth.hasRole('front_desk', 'hotel_admin');
  protected readonly today = inject(TenantService).today();

  protected readonly chips: FilterChip[] = this.isGuest
    ? [{ value: 'pending', label: 'Pending' }]
    : [
        { value: 'today', label: 'Today' },
        { value: 'arriving', label: 'Arriving' },
        { value: 'in_house', label: 'In-house' },
        { value: 'departing', label: 'Departing' },
        { value: 'pending', label: 'Pending' },
      ];

  protected readonly columns: TableColumn<Booking>[] = [
    { key: 'id', label: 'Booking', sortable: true, value: (b) => b.id },
    { key: 'guest', label: 'Guest', sortable: true, value: (b) => b.guest_name },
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
  protected readonly loading = signal(true);
  protected readonly error = signal<unknown>(null);
  protected readonly busyId = signal<number | null>(null);
  protected readonly highlight = signal<number[]>([]);

  /** calendar window */
  protected readonly calendarStart = signal(addDaysIso(this.today, -2));
  protected readonly calendarDays = CALENDAR_DAYS;
  protected readonly calendarEnd = computed(() => addDaysIso(this.calendarStart(), CALENDAR_DAYS - 1));
  protected readonly rooms = signal<Room[]>([]);

  private readonly chip = computed(() => (this.selected()[0] ?? null) as Chip | null);

  /** Search runs over the loaded rows: guest name or email, booking number, room number. */
  protected readonly visible = computed(() => {
    const q = this.search().trim().toLowerCase().replace(/^#/, '');
    const rows = this.bookings();
    if (!q) return rows;
    return rows.filter(
      (b) =>
        String(b.id) === q ||
        (b.guest_name ?? '').toLowerCase().includes(q) ||
        (b.guest_email ?? '').toLowerCase().includes(q) ||
        b.rooms.some((r) => r.room_number.toLowerCase() === q),
    );
  });

  /** more pages exist than the ones searched */
  protected readonly searchIsPartial = computed(() => !!this.search().trim() && (this.total() ?? 0) > this.bookings().length);

  ngOnInit(): void {
    this.load();
  }

  protected setView(view: 'list' | 'calendar'): void {
    this.view.set(view);
    this.load();
  }

  protected onChips(selected: string[]): void {
    this.selected.set(selected);
    this.page.set(1);
    this.load();
  }

  protected goTo(page: number): void {
    this.page.set(page);
    this.load();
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
    // Chips the API can filter on are paged on the server; the day-based
    // ones load the stays around today and are narrowed here.
    if (chip === 'today' || chip === 'arriving' || chip === 'departing') {
      return this.bookingsService.listAll({ from: addDaysIso(this.today, -1), to: this.today }).pipe(
        map((items) => {
          const rows = items.filter((b) => matchesDay(chip, b, this.today));
          this.bookings.set(rows);
          this.total.set(rows.length);
        }),
      );
    }
    const query: BookingQuery = { page: this.page(), per_page: PAGE_SIZE };
    if (chip === 'pending') query.status = 'pending';
    if (chip === 'in_house') query.status = 'checked_in';
    return this.bookingsService.list(query).pipe(
      map((page) => {
        this.bookings.set(page.items);
        this.total.set(page.pagination.total);
      }),
    );
  }

  private loadCalendar(): Observable<void> {
    const from = this.calendarStart();
    const to = addDaysIso(from, CALENDAR_DAYS - 1);
    return forkJoin([
      this.rooms().length ? of(this.rooms()) : this.roomsService.rooms(),
      this.bookingsService.listAll({ from, to }),
    ]).pipe(
      map(([rooms, items]) => {
        this.rooms.set(rooms);
        this.bookings.set(items);
        this.total.set(items.length);
      }),
    );
  }

  protected open(booking: Booking): void {
    this.drawers.open('booking', booking.id).subscribe(() => this.load());
  }

  protected rowActions(booking: Booking): ActionButton[] {
    return this.actions.for(booking).filter((a) => a.action === 'check-in' || a.action === 'cancel');
  }

  protected run(booking: Booking, button: ActionButton): void {
    this.busyId.set(booking.id);
    this.actions.run(booking, button).subscribe({
      next: (updated) => {
        this.bookings.update((rows) => rows.map((b) => (b.id === updated.id ? { ...b, ...updated } : b)));
        this.highlight.set([updated.id]);
      },
      error: (err: unknown) => {
        this.toast.error(friendlyError(err));
        this.busyId.set(null);
      },
      complete: () => this.busyId.set(null),
    });
  }

  protected nights(b: Booking): number {
    return daysBetween(b.check_in, b.check_out);
  }

  protected roomNumbers = roomNumbers;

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
      default:
        return this.isGuest ? 'Your stays will show up here.' : 'New reservations will show up here.';
    }
  });
}

function roomNumbers(b: Booking): string {
  return b.rooms.map((r) => r.room_number).join(', ');
}

/** Today: arriving, staying or leaving today. Arriving / departing: still to do. */
function matchesDay(chip: 'today' | 'arriving' | 'departing', b: Booking, today: string): boolean {
  switch (chip) {
    case 'arriving':
      return b.check_in === today && (b.status === 'pending' || b.status === 'confirmed');
    case 'departing':
      return b.check_out === today && b.status === 'checked_in';
    case 'today':
      return (
        b.status !== 'cancelled' &&
        b.status !== 'no_show' &&
        (b.check_in === today || b.check_out === today || (b.check_in < today && b.check_out > today))
      );
  }
}
