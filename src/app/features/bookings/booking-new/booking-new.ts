import { Component, computed, DestroyRef, HostListener, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { catchError, debounceTime, map, of, switchMap, tap } from 'rxjs';

import { Guest, PaymentMethod, Room, RoomType } from '../../../core/models/api.models';
import { AuthService } from '../../../core/services/auth.service';
import { BookingsService, NewBooking } from '../../../core/services/bookings.service';
import { GuestsService } from '../../../core/services/guests.service';
import { RoomsService } from '../../../core/services/rooms.service';
import { TenantService } from '../../../core/services/tenant.service';
import { apiFieldErrors } from '../../../core/utils/api-error';
import { addDaysIso, daysBetween, shortDay } from '../../../core/utils/dates';
import { plural } from '../../../core/utils/plural';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  Button,
  Control,
  DateRange,
  EmptyState,
  ErrorState,
  Field,
  FilterChip,
  FilterChips,
  friendlyError,
  NumberStepper,
  PageHeader,
  PreviewLock,
  Skeleton,
  StarDisplay,
  ToastService,
  HasUnsavedChanges,
} from '../../../shared/ui';

type StepId = 'stay' | 'guest' | 'payment' | 'review';

/** Mirrors BookingsController::MAX_ROOMS_PER_BOOKING. */
const MAX_ROOMS = 20;

/** Which step owns each API field error, so a rejected booking reopens the right step. */
const FIELD_STEP: Record<string, StepId> = {
  check_in: 'stay',
  check_out: 'stay',
  adults: 'stay',
  children: 'stay',
  rooms: 'stay',
  notes: 'guest',
  guest: 'guest',
  guest_id: 'guest',
  'guest.name': 'guest',
  'guest.email': 'guest',
  'guest.phone': 'guest',
  'guest.id_number': 'guest',
};

/** Free rooms of one type for the chosen dates. */
export interface TypeOffer {
  id: number;
  name: string;
  capacity: number;
  base_rate: string;
  rooms: Room[];
  rating: RoomType | undefined;
}

/**
 * Stepper: Stay and room → Guest → Payment → Review. Step 1 shows the free
 * rooms for the dates as they change (debounced); several types and several
 * rooms per type can be added. The summary beside it (a bottom bar on
 * phones) carries the step's main button. Prices are base rates: the API
 * prices each night (rate plans included), checks availability and locks
 * the rooms when booking.
 */
@Component({
  selector: 'app-booking-new',
  imports: [
    MoneyPipe,
    FormsModule,
    NgTemplateOutlet,
    IconComponent,
    PageHeader,
    PreviewLock,
    Button,
    Control,
    DateRange,
    EmptyState,
    ErrorState,
    Field,
    FilterChips,
    NumberStepper,
    Skeleton,
    StarDisplay,
  ],
  templateUrl: './booking-new.html',
  styleUrl: './booking-new.scss',
  host: { '(input)': 'dirty = true', '(change)': 'dirty = true' },
})
export class BookingNew implements OnInit, HasUnsavedChanges {
  /** the hotel's currency, passed to the pure money pipe */
  protected readonly currency = inject(TenantService).currency;
  private readonly roomsService = inject(RoomsService);
  private readonly bookings = inject(BookingsService);
  private readonly guests = inject(GuestsService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  /** Guests book for themselves; staff choose or create the guest. */
  protected readonly isStaff = this.auth.hasRole('front_desk', 'hotel_admin');
  /** Only finance roles may record payments (hotel_admin among the roles that book). */
  protected readonly canTakeDeposit = this.auth.hasRole('hotel_admin');

  protected readonly steps = computed<{ id: StepId; label: string; next: string }[]>(() => [
    { id: 'stay', label: 'Stay and room', next: this.isStaff ? 'Continue to guest' : 'Continue to details' },
    { id: 'guest', label: this.isStaff ? 'Guest' : 'Details', next: 'Continue to payment' },
    { id: 'payment', label: 'Payment', next: 'Continue to review' },
    { id: 'review', label: 'Review', next: '' },
  ]);
  protected readonly stepIndex = signal(0);
  /** furthest step reached; earlier steps can be reopened from the stepper */
  protected readonly reached = signal(0);
  protected readonly step = computed(() => this.steps()[this.stepIndex()].id);

  protected readonly tenant = inject(TenantService);
  protected readonly today = this.tenant.today();
  protected readonly roomTypes = signal<RoomType[]>([]);

  // walk-ins: tonight by default
  protected readonly checkIn = signal(this.today);
  protected readonly checkOut = signal(addDaysIso(this.today, 1));
  protected readonly adults = signal(2);
  protected readonly children = signal(0);
  protected party = { notes: '' };

  /** availability for the current dates; null until loaded */
  protected readonly available = signal<Room[] | null>(null);
  protected readonly searching = signal(false);
  protected readonly searchError = signal<unknown>(null);
  private readonly reload = signal(0);
  /** room type id → number of rooms added */
  protected readonly picks = signal<ReadonlyMap<number, number>>(new Map());
  /** room type ids shown (chips); empty = all */
  protected readonly typeFilter = signal<string[]>([]);
  /** phones: the summary bar opened into a sheet */
  protected readonly sheetOpen = signal(false);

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

  protected readonly nights = computed(() => Math.max(0, daysBetween(this.checkIn(), this.checkOut()) || 0));
  protected readonly guestCount = computed(() => this.adults() + this.children());
  protected readonly guestsText = computed(
    () => plural(this.adults(), 'adult') + (this.children() ? ', ' + plural(this.children(), 'child', 'children') : ''),
  );
  protected readonly stayText = computed(() => `${shortDay(this.checkIn(), this.today)} – ${shortDay(this.checkOut(), this.today)}`);

  /** free rooms grouped by type, cheapest first */
  protected readonly offers = computed<TypeOffer[]>(() => {
    const byType = new Map<number, TypeOffer>();
    for (const room of this.available() ?? []) {
      let offer = byType.get(room.room_type_id);
      if (!offer) {
        offer = {
          id: room.room_type_id,
          name: room.room_type_name,
          capacity: room.capacity,
          base_rate: room.base_rate,
          rooms: [],
          rating: this.roomTypes().find((t) => t.id === room.room_type_id),
        };
        byType.set(room.room_type_id, offer);
      }
      offer.rooms.push(room);
    }
    return [...byType.values()].sort((a, b) => Number(a.base_rate) - Number(b.base_rate) || a.name.localeCompare(b.name));
  });
  protected readonly shownOffers = computed(() => {
    const only = this.typeFilter();
    return only.length ? this.offers().filter((o) => only.includes(String(o.id))) : this.offers();
  });
  protected readonly typeChips = computed<FilterChip[]>(() => this.offers().map((o) => ({ value: String(o.id), label: o.name })));

  /** the rooms the booking will hold: the first free ones of each added type */
  protected readonly selectedRooms = computed(() =>
    this.offers().flatMap((o) => o.rooms.slice(0, this.picks().get(o.id) ?? 0)),
  );
  protected readonly selectedLines = computed(() =>
    this.offers()
      .filter((o) => this.picks().has(o.id))
      .map((o) => ({ offer: o, rooms: o.rooms.slice(0, this.picks().get(o.id)) })),
  );
  protected readonly selectedCapacity = computed(() => this.selectedRooms().reduce((sum, r) => sum + r.capacity, 0));
  protected readonly estimate = computed(() => this.selectedRooms().reduce((sum, r) => sum + Number(r.base_rate), 0) * this.nights());

  /** why step 1 can't continue yet (shown under the disabled button); null when it can */
  protected readonly stayBlocked = computed<string | null>(() => {
    if (this.nights() < 1) return 'Choose a check-out after check-in.';
    if (this.searching() || this.available() === null) return 'Checking which rooms are free…';
    const count = this.selectedRooms().length;
    if (count === 0) return 'Add at least one room.';
    if (count > MAX_ROOMS) return `Add at most ${MAX_ROOMS} rooms.`;
    if (this.selectedCapacity() < this.guestCount())
      return `These rooms sleep ${this.selectedCapacity()}; the booking is for ${plural(this.guestCount(), 'guest')}. Add a room.`;
    return null;
  });

  constructor() {
    // Free rooms follow the dates: debounced, latest answer wins.
    const query = computed(() => ({ check_in: this.checkIn(), check_out: this.checkOut(), reload: this.reload() }));
    toObservable(query)
      .pipe(
        tap(() => this.searching.set(true)),
        debounceTime(300),
        switchMap(({ check_in, check_out }) => {
          if (check_in < this.today || check_out <= check_in) return of({ rooms: null, err: null as unknown });
          return this.roomsService.available(check_in, check_out).pipe(
            map((rooms) => ({ rooms, err: null as unknown })),
            catchError((err: unknown) => of({ rooms: null, err })),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ rooms, err }) => {
        this.available.set(rooms);
        this.searchError.set(err);
        this.searching.set(false);
        this.keepPicksFree();
      });
  }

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

    const next = Math.min(this.stepIndex() + 1, this.steps().length - 1);
    this.stepIndex.set(next);
    this.reached.update((r) => Math.max(r, next));
    this.sheetOpen.set(false);
  }

  /** Inline checks for one step (the API repeats them on booking). */
  private validate(step: StepId): Record<string, string> {
    const e: Record<string, string> = {};
    switch (step) {
      case 'stay': {
        if (this.checkIn() < this.today) e['check_in'] = 'Check-in cannot be in the past.';
        const blocked = this.stayBlocked();
        if (blocked) e['rooms'] = blocked;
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

  protected retrySearch(): void {
    this.reload.update((n) => n + 1);
  }

  protected setDates(): void {
    this.dirty = true;
    if (this.fieldErrors()['check_in'] || this.fieldErrors()['rooms']) this.fieldErrors.set({});
  }

  protected setParty(): void {
    this.dirty = true;
    if (this.fieldErrors()['rooms']) this.fieldErrors.set({});
  }

  protected readonly plural = plural;

  /** "201, 202" (the first few, then "+3 more") */
  protected roomList(offer: TypeOffer): string {
    return this.numbers(offer.rooms);
  }

  protected numbers(rooms: Room[]): string {
    const shown = rooms.slice(0, 4).map((r) => r.room_number).join(', ');
    return rooms.length > 4 ? `${shown} +${rooms.length - 4} more` : shown;
  }

  /** rooms of this type added (0 = none) */
  protected added(offer: TypeOffer): number {
    return this.picks().get(offer.id) ?? 0;
  }

  /** Adds one room of the type, or (count 0) removes the type. */
  protected setPick(offer: TypeOffer, count: number): void {
    this.dirty = true;
    this.picks.update((m) => {
      const next = new Map(m);
      const n = Math.min(Math.max(0, count), offer.rooms.length);
      if (n) next.set(offer.id, n);
      else next.delete(offer.id);
      return next;
    });
    if (this.fieldErrors()['rooms']) this.fieldErrors.set({});
  }

  /** After new dates: fewer free rooms of a type than added keeps only what is free. */
  private keepPicksFree(): void {
    const free = new Map(this.offers().map((o) => [o.id, o.rooms.length]));
    const kept = new Map<number, number>();
    for (const [id, n] of this.picks()) {
      const left = Math.min(n, free.get(id) ?? 0);
      if (left) kept.set(id, left);
    }
    if (kept.size !== this.picks().size || [...kept].some(([id, n]) => this.picks().get(id) !== n)) this.picks.set(kept);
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
      rooms: this.selectedRooms().map((r) => r.id),
      check_in: this.checkIn(),
      check_out: this.checkOut(),
      adults: this.adults(),
      children: this.children(),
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
            if (order[owning] === 'stay') this.retrySearch(); // a room may have been taken meanwhile
            this.stepIndex.set(owning);
          }
        },
      });
  }

  protected methodLabel(m: PaymentMethod): string {
    return m === 'gcash' ? 'GCash' : m === 'bank_transfer' ? 'Bank transfer' : m[0].toUpperCase() + m.slice(1);
  }
}
