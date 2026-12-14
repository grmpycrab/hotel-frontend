import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { Booking, BookingStatus } from '../../../core/models/api.models';
import { AuthService } from '../../../core/services/auth.service';
import { BookingsService } from '../../../core/services/bookings.service';
import { apiErrorMessage } from '../../../core/utils/api-error';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { PageHeader, PreviewLock } from '../../../shared/ui';
import { DetailLink } from '../../details/detail-drawer';

const PER_PAGE = 20;

@Component({
  selector: 'app-booking-list',
  imports: [MoneyPipe, DatePipe, FormsModule, RouterLink, IconComponent, PageHeader, PreviewLock, DetailLink],
  templateUrl: './booking-list.html',
})
export class BookingList implements OnInit {
  private readonly bookingsService = inject(BookingsService);
  private readonly auth = inject(AuthService);

  protected readonly statuses: BookingStatus[] = ['pending', 'confirmed', 'checked_in', 'checked_out', 'cancelled', 'no_show'];

  protected readonly bookings = signal<Booking[]>([]);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly cancellingId = signal<number | null>(null);

  protected filter: { status: BookingStatus | ''; from: string; to: string } = { status: '', from: '', to: '' };

  /** Mirrors the API rule: guest, front_desk and hotel_admin may book and cancel. */
  protected readonly canBook = this.auth.hasRole('guest', 'front_desk', 'hotel_admin');
  protected readonly isGuest = this.auth.hasRole('guest');

  ngOnInit(): void {
    this.load();
  }

  protected search(): void {
    this.page.set(1);
    this.load();
  }

  protected goTo(page: number): void {
    this.page.set(page);
    this.load();
  }

  protected lastPage(): number {
    return Math.max(1, Math.ceil(this.total() / PER_PAGE));
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);

    this.bookingsService
      .list({
        status: this.filter.status || undefined,
        from: this.filter.from || undefined,
        to: this.filter.to || undefined,
        page: this.page(),
        per_page: PER_PAGE,
      })
      .subscribe({
        next: (page) => {
          this.bookings.set(page.items);
          this.total.set(page.pagination.total);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.error.set(apiErrorMessage(err, 'Could not load bookings.'));
          this.loading.set(false);
        },
      });
  }

  protected canCancel(booking: Booking): boolean {
    return this.canBook && (booking.status === 'pending' || booking.status === 'confirmed');
  }

  protected cancel(booking: Booking): void {
    if (!confirm(`Cancel booking #${booking.id}?`)) {
      return;
    }

    this.cancellingId.set(booking.id);
    this.bookingsService.cancel(booking.id).subscribe({
      next: (updated) => {
        this.bookings.update((list) => list.map((b) => (b.id === updated.id ? { ...b, ...updated } : b)));
        this.cancellingId.set(null);
      },
      error: (err: unknown) => {
        this.error.set(apiErrorMessage(err, 'Could not cancel the booking.'));
        this.cancellingId.set(null);
      },
    });
  }

  protected roomNumbers(booking: Booking): string {
    return booking.rooms.map((r) => r.room_number).join(', ');
  }
}
