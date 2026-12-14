import { CurrencyPipe, DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Booking, PaymentReport } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { BookingsService } from '../../core/services/bookings.service';
import { PaymentsService } from '../../core/services/payments.service';
import { apiErrorMessage } from '../../core/utils/api-error';
import { IconComponent, IconName } from '../../shared/components/icon/icon.component';
import { isoDate } from '../../core/utils/dates';

interface Stat {
  label: string;
  value: number | string;
  hint: string;
  icon: IconName;
  link: string;
}

const ROLE_GREETING: Record<string, string> = {
  hotel_admin: 'Hotel admin',
  front_desk: 'Front desk',
  accounting: 'Accounting',
  guest: 'Welcome back',
};

const ACTIVE = ['pending', 'confirmed', 'checked_in'];

/**
 * Home screen: greeting banner plus what matters today for the role.
 * Front desk / admin: arrivals, departures, in-house, pending.
 * Accounting: today's payments. Guest: their current and upcoming stays.
 * Built only from existing endpoints (bookings list, payments report).
 */
@Component({
  selector: 'app-dashboard',
  imports: [CurrencyPipe, DatePipe, NgTemplateOutlet, RouterLink, IconComponent],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly bookings = inject(BookingsService);
  private readonly payments = inject(PaymentsService);

  protected readonly user = this.auth.user;
  protected readonly isStaff = this.auth.hasRole('front_desk', 'hotel_admin');
  protected readonly isFinance = this.auth.hasRole('accounting', 'hotel_admin');
  protected readonly isGuest = this.auth.hasRole('guest');

  protected readonly today = isoDate(new Date());
  protected readonly now = new Date();
  protected readonly greeting = greetingFor(this.now.getHours());
  protected readonly roleLabel = ROLE_GREETING[this.user()?.role ?? ''] ?? '';

  /** Bookings whose stay touches today (incl. today's departures). */
  protected readonly todays = signal<Booking[]>([]);
  protected readonly upcoming = signal<Booking[]>([]);
  protected readonly report = signal<PaymentReport | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly arrivals = computed(() =>
    this.todays().filter((b) => b.check_in === this.today && (b.status === 'pending' || b.status === 'confirmed')),
  );
  protected readonly departures = computed(() =>
    this.todays().filter((b) => b.check_out === this.today && b.status === 'checked_in'),
  );
  protected readonly inHouse = computed(() => this.todays().filter((b) => b.status === 'checked_in'));
  /** All pending bookings not yet past check-out, not only today's (API total). */
  protected readonly pendingTotal = signal(0);

  protected readonly stats = computed<Stat[]>(() => {
    const stats: Stat[] = [];
    if (this.isStaff) {
      stats.push(
        { label: 'Arrivals today', value: this.arrivals().length, hint: 'Waiting to check in', icon: 'arrowIn', link: '/bookings' },
        { label: 'Departures today', value: this.departures().length, hint: 'Due to check out', icon: 'arrowOut', link: '/bookings' },
        { label: 'In-house', value: this.inHouse().length, hint: 'Guests checked in', icon: 'bed', link: '/bookings' },
        { label: 'Pending', value: this.pendingTotal(), hint: 'Need confirmation', icon: 'clock', link: '/bookings' },
      );
    }
    const report = this.report();
    if (this.isFinance && report) {
      stats.push({ label: 'Received today', value: report.totals.net, hint: `${report.items.length} transaction(s)`, icon: 'wallet', link: '/payments' });
    }
    return stats;
  });

  ngOnInit(): void {
    let pendingCalls = 0;
    const done = () => {
      if (--pendingCalls === 0) this.loading.set(false);
    };
    const fail = (err: unknown) => {
      this.error.set(apiErrorMessage(err, 'Could not load the dashboard.'));
      done();
    };

    if (this.isStaff) {
      pendingCalls += 2;
      // Stays overlapping yesterday..today = in-house + today's arrivals and departures.
      this.bookings.listAll({ from: isoDate(addDays(this.now, -1)), to: this.today }).subscribe({
        next: (items) => {
          this.todays.set(items.filter((b) => ACTIVE.includes(b.status)));
          done();
        },
        error: fail,
      });
      this.bookings.list({ status: 'pending', from: this.today, per_page: 1 }).subscribe({
        next: (page) => {
          this.pendingTotal.set(page.pagination.total);
          done();
        },
        error: fail,
      });
    }
    if (this.isGuest) {
      pendingCalls++;
      this.bookings.list({ from: this.today, per_page: 5 }).subscribe({
        next: (page) => {
          this.upcoming.set(page.items.filter((b) => ACTIVE.includes(b.status)).reverse());
          done();
        },
        error: fail,
      });
    }
    if (this.isFinance) {
      pendingCalls++;
      this.payments.report(this.today, this.today).subscribe({
        next: (report) => {
          this.report.set(report);
          done();
        },
        error: fail,
      });
    }
    if (pendingCalls === 0) this.loading.set(false);
  }

  protected roomNumbers(b: Booking): string {
    return b.rooms.map((r) => r.room_number).join(', ');
  }
}

function greetingFor(hour: number): string {
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

function addDays(d: Date, days: number): Date {
  const copy = new Date(d);
  copy.setDate(copy.getDate() + days);
  return copy;
}
