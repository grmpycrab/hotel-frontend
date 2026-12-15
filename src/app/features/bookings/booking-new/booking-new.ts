import { DatePipe } from '@angular/common';
import { Component, computed, HostListener, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';

import { Guest, PaymentMethod, Room, RoomType } from '../../../core/models/api.models';
import { AuthService } from '../../../core/services/auth.service';
import { BookingsService, NewBooking } from '../../../core/services/bookings.service';
import { GuestsService } from '../../../core/services/guests.service';
import { RoomsService } from '../../../core/services/rooms.service';
import { TenantService } from '../../../core/services/tenant.service';
import { apiFieldErrors } from '../../../core/utils/api-error';
import { addDaysIso, daysBetween } from '../../../core/utils/dates';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  Button,
  Control,
  EmptyState,
  ErrorState,
  Field,
  friendlyError,
  PageHeader,
  PreviewLock,
  Skeleton,
  StarDisplay,
  StatusPill,
  ToastService,
  HasUnsavedChanges,
} from '../../../shared/ui';

type StepId = 'dates' | 'room' | 'guest' | 'payment' | 'review';

/** Mirrors BookingsController::MAX_ROOMS_PER_BOOKING. */
const MAX_ROOMS = 20;

/** Which step owns each API field error, so a rejected booking reopens the right step. */
const FIELD_STEP: Record<string, StepId> = {
  check_in: 'dates',
  check_out: 'dates',
  adults: 'dates',
  children: 'dates',
  rooms: 'room',
  notes: 'guest',
  guest: 'guest',
  guest_id: 'guest',
  'guest.name': 'guest',
  'guest.email': 'guest',
  'guest.phone': 'guest',
  'guest.id_number': 'guest',
};

/**
 * Stepper: Dates → Room → Guest → Payment → Review, with a running summary
 * beside it. Each step is checked before moving on; the API checks again on
 * booking. Prices are base rates: the API prices each night (rate plans
 * included) and the booking screen shows the confirmed total.
 */
@Component({
  selector: 'app-booking-new',
  imports: [
    MoneyPipe,
    DatePipe,
    FormsModule,
    IconComponent,
    PageHeader,
    PreviewLock,
    Button,
    Control,
    EmptyState,
    ErrorState,
    Field,
    Skeleton,
    StarDisplay,
    StatusPill,
  ],
  templateUrl: './booking-new.html',
  styleUrl: './booking-new.scss',
  host: { '(input)': 'dirty = true', '(change)': 'dirty = true' },
})
export class BookingNew implements OnInit, HasUnsavedChanges {
  private readonly roomsService = inject(RoomsService);
  private readonly bookings = inject(BookingsService);
  private readonly guests = inject(GuestsService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);

  /** Guests book for themselves; staff choose or create the guest. */
  protected readonly isStaff = this.auth.hasRole('front_desk', 'hotel_admin');
  /** Only finance roles may record payments (hotel_admin among the roles that book). */
  protected readonly canTakeDeposit = this.auth.hasRole('hotel_admin');

  protected readonly steps = computed<{ id: StepId; label: string }[]>(() => [
    { id: 'dates', label: 'Dates' },
    { id: 'room', label: 'Room' },
    { id: 'guest', label: this.isStaff ? 'Guest' : 'Details' },
    { id: 'payment', label: 'Payment' },
    { id: 'review', label: 'Review' },
  ]);
  protected readonly stepIndex = signal(0);
  /** furthest step reached; earlier steps can be reopened from the stepper */
  protected readonly reached = signal(0);
  protected readonly step = computed(() => this.steps()[this.stepIndex()].id);

  protected readonly tenant = inject(TenantService);
  protected readonly today = this.tenant.today();
  protected readonly roomTypes = signal<RoomType[]>([]);

  /** the room type's rating (cached from reviews), for the room cards */
  protected typeRating(roomTypeId: number): RoomType | undefined {
    return this.roomTypes().find((t) => t.id === roomTypeId);
  }
  protected stay = { check_in: addDaysIso(this.today, 1), check_out: addDaysIso(this.today, 2), room_type_id: '' as number | '' };
  protected party = { adults: 1, children: 0, notes: '' };

  /** availability for `searchedFor`; null until searched */
  protected readonly available = signal<Room[] | null>(null);
  protected readonly searching = signal(false);
  protected readonly searchError = signal<unknown>(null);
  private searchedFor = '';
  protected readonly selected = signal<ReadonlySet<number>>(new Set());

  protected guestMode: 'existing' | 'new' = 'new';
  protected guestQuery = '';
  protected readonly guestMatches = signal<Guest[] | null>(null);
  protected readonly guestSearching = signal(false);
  protected readonly chosenGuest = signal<Guest | null>(null);
  protected newGuest = { name: '', email: '', phone: '', id_number: '' };

  protected readonly methods: PaymentMethod[] = ['cash', 'card', 'gcash', 'bank_transfer', 'other'];
  protected deposit = { amount: '', method: 'cash' as PaymentMethod, reference_no: '' };

  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly fieldErrors = signal<Record<string, string>>({});
  /** set by any input in the form; cleared once booked */
  protected dirty = false;

  protected readonly selectedRooms = computed(() => (this.available() ?? []).filter((r) => this.selected().has(r.id)));
  protected readonly selectedCapacity = computed(() => this.selectedRooms().reduce((sum, r) => sum + r.capacity, 0));
  /** signals don't track the plain `stay` object, so the summary reads it on every check */
  protected nights(): number {
    return Math.max(0, daysBetween(this.stay.check_in, this.stay.check_out) || 0);
  }
  protected readonly estimate = computed(() => this.selectedRooms().reduce((sum, r) => sum + Number(r.base_rate), 0));

  ngOnInit(): void {
    this.roomsService.roomTypes().subscribe({ next: (types) => this.roomTypes.set(types), error: () => undefined });
  }

  /** Leaving for another screen with unsaved input asks first (route hook). */
  hasUnsavedChanges(): boolean {
    return this.dirty && !this.saving();
  }

  /** Browser close / reload with unsaved input asks first. */
  @HostListener('window:beforeunload', ['$event'])
  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.dirty && !this.saving()) event.preventDefault();
  }

  protected goTo(index: number): void {
    if (index <= this.reached()) this.stepIndex.set(index);
  }

  protected back(): void {
    this.stepIndex.update((i) => Math.max(0, i - 1));
  }

  protected next(): void {
    const errors = this.validate(this.step());
    this.fieldErrors.set(errors);
    this.error.set(null);
    if (Object.keys(errors).length) return;

    if (this.step() === 'dates') this.searchRooms();
    const next = Math.min(this.stepIndex() + 1, this.steps().length - 1);
    this.stepIndex.set(next);
    this.reached.update((r) => Math.max(r, next));
  }

  /** Inline checks for one step (the API repeats them on booking). */
  private validate(step: StepId): Record<string, string> {
    const e: Record<string, string> = {};
    switch (step) {
      case 'dates': {
        if (!this.stay.check_in) e['check_in'] = 'Choose a check-in date.';
        else if (this.stay.check_in < this.today) e['check_in'] = 'Check-in cannot be in the past.';
        if (!this.stay.check_out) e['check_out'] = 'Choose a check-out date.';
        else if (this.stay.check_in && this.stay.check_out <= this.stay.check_in) e['check_out'] = 'Check-out must be after check-in.';
        const adults = Number(this.party.adults);
        if (!Number.isInteger(adults) || adults < 1 || adults > 50) e['adults'] = 'Enter 1 to 50 adults.';
        const children = Number(this.party.children) || 0;
        if (!Number.isInteger(children) || children < 0 || children > 50) e['children'] = 'Enter 0 to 50 children.';
        break;
      }
      case 'room': {
        const count = this.selected().size;
        const guests = Number(this.party.adults) + (Number(this.party.children) || 0);
        if (count === 0) e['rooms'] = 'Choose at least one room.';
        else if (count > MAX_ROOMS) e['rooms'] = `Choose at most ${MAX_ROOMS} rooms.`;
        else if (this.selectedCapacity() < guests)
          e['rooms'] = `These rooms sleep ${this.selectedCapacity()}, but the booking is for ${guests} guests.`;
        break;
      }
      case 'guest':
        if (!this.isStaff) break;
        if (this.guestMode === 'existing') {
          if (!this.chosenGuest()) e['guest_id'] = 'Search and choose a guest.';
        } else {
          if (!this.newGuest.name.trim()) e['guest.name'] = 'Enter the guest’s name.';
          const email = this.newGuest.email.trim();
          if (!email) e['guest.email'] = 'Enter the guest’s email.';
          else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e['guest.email'] = 'Enter a valid email address.';
        }
        break;
      case 'payment': {
        const amount = String(this.deposit.amount).trim();
        if (this.canTakeDeposit && amount) {
          const value = Number(amount);
          if (!Number.isFinite(value) || value <= 0) e['amount'] = 'Enter an amount above zero, or leave it empty.';
        }
        break;
      }
    }
    return e;
  }

  /** Availability for the chosen dates; kept (with the selection) while the dates don't change. */
  protected searchRooms(): void {
    const key = `${this.stay.check_in}|${this.stay.check_out}|${this.stay.room_type_id}`;
    if (key === this.searchedFor && this.available() && !this.searchError()) return;
    this.searchedFor = key;
    this.searching.set(true);
    this.searchError.set(null);
    this.selected.set(new Set());
    this.roomsService.available(this.stay.check_in, this.stay.check_out, this.stay.room_type_id || undefined).subscribe({
      next: (rooms) => {
        this.available.set(rooms);
        this.searching.set(false);
      },
      error: (err: unknown) => {
        this.available.set(null);
        this.searchError.set(err);
        this.searching.set(false);
      },
    });
  }

  protected retrySearch(): void {
    this.searchedFor = '';
    this.searchRooms();
  }

  protected toggle(room: Room): void {
    this.dirty = true;
    this.selected.update((set) => {
      const next = new Set(set);
      if (!next.delete(room.id)) next.add(room.id);
      return next;
    });
    if (this.fieldErrors()['rooms']) this.fieldErrors.set({});
  }

  protected findGuests(): void {
    const q = this.guestQuery.trim();
    if (!q) return;
    this.guestSearching.set(true);
    this.guests.list({ q, per_page: 10 }).subscribe({
      next: (page) => {
        this.guestMatches.set(page.items);
        this.guestSearching.set(false);
      },
      error: (err: unknown) => {
        this.error.set(friendlyError(err));
        this.guestSearching.set(false);
      },
    });
  }

  protected chooseGuest(guest: Guest): void {
    this.chosenGuest.set(guest);
    this.fieldErrors.set({});
  }

  protected guestName(): string {
    if (!this.isStaff) return this.auth.user()?.name ?? 'You';
    return this.guestMode === 'existing' ? (this.chosenGuest()?.name ?? '') : this.newGuest.name.trim();
  }

  protected book(): void {
    const booking: NewBooking = {
      rooms: [...this.selected()],
      check_in: this.stay.check_in,
      check_out: this.stay.check_out,
      adults: Number(this.party.adults),
      children: Number(this.party.children) || 0,
      notes: this.party.notes.trim() || undefined,
    };
    if (this.isStaff) {
      const chosen = this.chosenGuest();
      if (this.guestMode === 'existing' && chosen) {
        booking.guest_id = chosen.id;
      } else {
        booking.guest = {
          name: this.newGuest.name.trim(),
          email: this.newGuest.email.trim() || undefined,
          phone: this.newGuest.phone.trim() || undefined,
          id_number: this.newGuest.id_number.trim() || undefined,
        };
      }
    }

    const amount = this.canTakeDeposit ? String(this.deposit.amount).trim() : '';
    this.saving.set(true);
    this.error.set(null);
    this.fieldErrors.set({});

    this.bookings
      .create(booking)
      .pipe(
        // The deposit is a separate request; a failure there keeps the booking.
        switchMap((created) =>
          !amount
            ? of({ created, depositError: null as unknown })
            : this.bookings
                .recordPayment(created.id, {
                  amount,
                  method: this.deposit.method,
                  type: 'deposit',
                  reference_no: this.deposit.reference_no.trim() || undefined,
                })
                .pipe(
                  map(() => ({ created, depositError: null as unknown })),
                  catchError((err: unknown) => of({ created, depositError: err })),
                ),
        ),
      )
      .subscribe({
        next: ({ created, depositError }) => {
          this.dirty = false;
          if (depositError) {
            this.toast.error(`Booking #${created.id} was created, but the deposit wasn't recorded: ${friendlyError(depositError)}`);
          } else {
            this.toast.success(`Booking #${created.id} created.`);
          }
          void this.router.navigate(['/bookings', created.id]);
        },
        error: (err: unknown) => {
          const fields = apiFieldErrors(err);
          this.error.set(friendlyError(err));
          this.fieldErrors.set(fields);
          this.saving.set(false);
          // reopen the earliest step with a field error
          const order = this.steps().map((s) => s.id);
          const owning = Object.keys(fields)
            .map((k) => FIELD_STEP[k])
            .filter(Boolean)
            .map((id) => order.indexOf(id))
            .sort((a, b) => a - b)[0];
          if (owning !== undefined) {
            if (order[owning] === 'room') this.retrySearch(); // a room may have been taken meanwhile
            this.stepIndex.set(owning);
          }
        },
      });
  }

  protected methodLabel(m: PaymentMethod): string {
    return m === 'gcash' ? 'GCash' : m === 'bank_transfer' ? 'Bank transfer' : m[0].toUpperCase() + m.slice(1);
  }
}
