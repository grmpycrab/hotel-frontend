import { DatePipe } from '@angular/common';
import { Component, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { Booking, BookingStatus, PaymentMethod, PaymentSummary, PaymentType } from '../../../core/models/api.models';
import { AuthService } from '../../../core/services/auth.service';
import { BookingAction, BookingsService } from '../../../core/services/bookings.service';
import { apiErrorMessage, apiFieldErrors } from '../../../core/utils/api-error';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';

interface ActionButton {
  action: BookingAction;
  label: string;
  /** statuses the API allows this action from (BookingModel::TRANSITIONS) */
  from: BookingStatus[];
  staffOnly: boolean;
  confirm?: string;
}

const ACTIONS: ActionButton[] = [
  { action: 'confirm', label: 'Confirm', from: ['pending'], staffOnly: true },
  { action: 'check-in', label: 'Check in', from: ['pending', 'confirmed'], staffOnly: true },
  { action: 'check-out', label: 'Check out', from: ['checked_in'], staffOnly: true },
  { action: 'no-show', label: 'Mark no-show', from: ['pending', 'confirmed'], staffOnly: true, confirm: 'Mark this booking as a no-show?' },
  { action: 'cancel', label: 'Cancel booking', from: ['pending', 'confirmed'], staffOnly: false, confirm: 'Cancel this booking?' },
];

/**
 * One reservation: its rooms, status actions for the signed-in role, and
 * (for accounting / hotel_admin) payments and refunds. Date rules such as
 * "check-in only during the stay" are enforced by the API and shown as
 * its error message.
 */
@Component({
  selector: 'app-booking-detail',
  imports: [MoneyPipe, DatePipe, FormsModule, RouterLink, IconComponent],
  templateUrl: './booking-detail.html',
})
export class BookingDetail implements OnInit {
  /** route param, bound via withComponentInputBinding() */
  readonly id = input.required<string>();

  private readonly bookings = inject(BookingsService);
  private readonly auth = inject(AuthService);

  protected readonly isStaff = this.auth.hasRole('front_desk', 'hotel_admin');
  protected readonly canCancel = this.auth.hasRole('guest', 'front_desk', 'hotel_admin');
  protected readonly isFinance = this.auth.hasRole('accounting', 'hotel_admin');

  protected readonly methods: PaymentMethod[] = ['cash', 'card', 'gcash', 'bank_transfer', 'other'];
  protected readonly types: PaymentType[] = ['deposit', 'full', 'refund'];

  protected readonly booking = signal<Booking | null>(null);
  protected readonly payments = signal<PaymentSummary | null>(null);
  protected readonly loading = signal(true);
  protected readonly busy = signal<BookingAction | 'payment' | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly fieldErrors = signal<Record<string, string>>({});

  protected payment = { amount: '', method: 'cash' as PaymentMethod, type: 'deposit' as PaymentType, reference_no: '' };

  ngOnInit(): void {
    this.bookings.get(this.bookingId()).subscribe({
      next: (booking) => {
        this.booking.set(booking);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(apiErrorMessage(err, 'Could not load the booking.'));
        this.loading.set(false);
      },
    });

    if (this.isFinance) {
      this.bookings.payments(this.bookingId()).subscribe({
        next: (summary) => this.payments.set(summary),
        error: (err: unknown) => this.error.set(apiErrorMessage(err, 'Could not load payments.')),
      });
    }
  }

  protected actionsFor(booking: Booking): ActionButton[] {
    return ACTIONS.filter(
      (a) => a.from.includes(booking.status) && (a.staffOnly ? this.isStaff : this.canCancel),
    );
  }

  protected run(button: ActionButton): void {
    if (button.confirm && !confirm(button.confirm)) {
      return;
    }

    this.busy.set(button.action);
    this.error.set(null);
    this.notice.set(null);

    this.bookings.act(this.bookingId(), button.action).subscribe({
      next: (updated) => {
        this.booking.set(updated);
        this.notice.set(`Booking is now ${updated.status.replace('_', ' ')}.`);
        this.busy.set(null);
      },
      error: (err: unknown) => {
        this.error.set(apiErrorMessage(err, 'Could not update the booking.'));
        this.busy.set(null);
      },
    });
  }

  protected recordPayment(): void {
    this.busy.set('payment');
    this.error.set(null);
    this.notice.set(null);
    this.fieldErrors.set({});

    this.bookings
      .recordPayment(this.bookingId(), {
        amount: String(this.payment.amount).trim(),
        method: this.payment.method,
        type: this.payment.type,
        reference_no: this.payment.reference_no.trim() || undefined,
      })
      .subscribe({
        next: (summary) => {
          this.payments.set(summary);
          this.payment = { ...this.payment, amount: '', reference_no: '' };
          this.notice.set('Payment recorded.');
          this.busy.set(null);
        },
        error: (err: unknown) => {
          this.error.set(apiErrorMessage(err, 'Could not record the payment.'));
          this.fieldErrors.set(apiFieldErrors(err));
          this.busy.set(null);
        },
      });
  }

  private bookingId(): number {
    return Number(this.id());
  }
}
