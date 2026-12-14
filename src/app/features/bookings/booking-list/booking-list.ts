import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';

import { ApiErrorBody, Booking } from '../../../core/models/api.models';
import { AuthService } from '../../../core/services/auth.service';
import { BookingsService } from '../../../core/services/bookings.service';

@Component({
  selector: 'app-booking-list',
  imports: [CurrencyPipe, DatePipe],
  templateUrl: './booking-list.html',
  styleUrl: './booking-list.scss',
})
export class BookingList implements OnInit {
  private readonly bookingsService = inject(BookingsService);
  private readonly auth = inject(AuthService);

  protected readonly bookings = signal<Booking[]>([]);
  protected readonly total = signal(0);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly cancellingId = signal<number | null>(null);

  /** Mirrors the API rule: guest, front_desk and hotel_admin may cancel. */
  protected readonly canCancelRole = this.auth.hasRole('guest', 'front_desk', 'hotel_admin');

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);

    this.bookingsService.list().subscribe({
      next: (page) => {
        this.bookings.set(page.items);
        this.total.set(page.pagination.total);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(messageFor(err, 'Could not load bookings.'));
        this.loading.set(false);
      },
    });
  }

  protected canCancel(booking: Booking): boolean {
    return this.canCancelRole && (booking.status === 'pending' || booking.status === 'confirmed');
  }

  protected cancel(booking: Booking): void {
    if (!confirm(`Cancel booking #${booking.id}?`)) {
      return;
    }

    this.cancellingId.set(booking.id);
    this.bookingsService.cancel(booking.id).subscribe({
      next: (updated) => {
        this.bookings.update((list) => list.map((b) => (b.id === updated.id ? updated : b)));
        this.cancellingId.set(null);
      },
      error: (err: unknown) => {
        this.error.set(messageFor(err, 'Could not cancel the booking.'));
        this.cancellingId.set(null);
      },
    });
  }

  protected roomNumbers(booking: Booking): string {
    return booking.rooms.map((r) => r.room_number).join(', ');
  }
}

function messageFor(err: unknown, fallback: string): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) {
      return 'Cannot reach the server. Is the API running?';
    }
    const body = err.error as Partial<ApiErrorBody> | null;
    if (body?.message) {
      return body.message;
    }
  }
  return fallback;
}
