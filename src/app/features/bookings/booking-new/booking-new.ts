import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { Guest, Room, RoomType } from '../../../core/models/api.models';
import { AuthService } from '../../../core/services/auth.service';
import { NewBooking, BookingsService } from '../../../core/services/bookings.service';
import { GuestsService } from '../../../core/services/guests.service';
import { RoomsService } from '../../../core/services/rooms.service';
import { apiErrorMessage, apiFieldErrors } from '../../../core/utils/api-error';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { addDaysIso } from '../../../core/utils/dates';
import { TenantService } from '../../../core/services/tenant.service';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { PageHeader, PreviewLock } from '../../../shared/ui';

/**
 * Two steps: search availability for the dates, then pick one or more rooms
 * (one reservation, several rooms) and, for staff, the guest. Prices shown
 * are base rates; the API prices each night (rate plans included) and
 * returns the real total on the created booking.
 */
@Component({
  selector: 'app-booking-new',
  imports: [MoneyPipe, FormsModule, IconComponent, PageHeader, PreviewLock],
  templateUrl: './booking-new.html',
})
export class BookingNew implements OnInit {
  private readonly rooms = inject(RoomsService);
  private readonly bookings = inject(BookingsService);
  private readonly guests = inject(GuestsService);
  private readonly router = inject(Router);

  /** Guests book for themselves; staff choose or create the guest. */
  protected readonly isStaff = inject(AuthService).hasRole('front_desk', 'hotel_admin');

  protected readonly roomTypes = signal<RoomType[]>([]);
  protected readonly available = signal<Room[] | null>(null);
  protected readonly selected = signal<ReadonlySet<number>>(new Set());
  protected readonly searching = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly fieldErrors = signal<Record<string, string>>({});

  private readonly hotelToday = inject(TenantService).today();
  protected stay = { check_in: addDaysIso(this.hotelToday, 1), check_out: addDaysIso(this.hotelToday, 2), room_type_id: '' as number | '' };
  protected party = { adults: 1, children: 0, notes: '' };

  protected guestMode: 'existing' | 'new' = 'new';
  protected guestQuery = '';
  protected readonly guestMatches = signal<Guest[]>([]);
  protected guestId: number | null = null;
  protected newGuest = { name: '', email: '', phone: '', id_number: '' };

  protected readonly selectedRooms = computed(() => (this.available() ?? []).filter((r) => this.selected().has(r.id)));
  protected readonly selectedCapacity = computed(() => this.selectedRooms().reduce((sum, r) => sum + r.capacity, 0));

  ngOnInit(): void {
    this.rooms.roomTypes().subscribe({ next: (types) => this.roomTypes.set(types), error: () => undefined });
  }

  protected search(): void {
    this.searching.set(true);
    this.error.set(null);
    this.fieldErrors.set({});
    this.selected.set(new Set());

    this.rooms.available(this.stay.check_in, this.stay.check_out, this.stay.room_type_id || undefined).subscribe({
      next: (rooms) => {
        this.available.set(rooms);
        this.searching.set(false);
      },
      error: (err: unknown) => {
        this.available.set(null);
        this.error.set(apiErrorMessage(err, 'Could not check availability.'));
        this.fieldErrors.set(apiFieldErrors(err));
        this.searching.set(false);
      },
    });
  }

  protected toggle(room: Room): void {
    this.selected.update((set) => {
      const next = new Set(set);
      if (!next.delete(room.id)) next.add(room.id);
      return next;
    });
  }

  protected nights(): number {
    const ms = Date.parse(this.stay.check_out) - Date.parse(this.stay.check_in);
    return Number.isFinite(ms) ? Math.max(0, Math.round(ms / 86_400_000)) : 0;
  }

  protected findGuests(): void {
    this.guests.list({ q: this.guestQuery, per_page: 10 }).subscribe({
      next: (page) => this.guestMatches.set(page.items),
      error: (err: unknown) => this.error.set(apiErrorMessage(err, 'Could not search guests.')),
    });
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
      if (this.guestMode === 'existing') {
        if (this.guestId === null) {
          this.fieldErrors.set({ guest_id: 'Choose a guest' });
          return;
        }
        booking.guest_id = this.guestId;
      } else {
        booking.guest = {
          name: this.newGuest.name.trim(),
          email: this.newGuest.email.trim() || undefined,
          phone: this.newGuest.phone.trim() || undefined,
          id_number: this.newGuest.id_number.trim() || undefined,
        };
      }
    }

    this.saving.set(true);
    this.error.set(null);
    this.fieldErrors.set({});

    this.bookings.create(booking).subscribe({
      next: (created) => void this.router.navigate(['/bookings', created.id]),
      error: (err: unknown) => {
        this.error.set(apiErrorMessage(err, 'Could not create the booking.'));
        this.fieldErrors.set(apiFieldErrors(err));
        this.saving.set(false);
      },
    });
  }
}
