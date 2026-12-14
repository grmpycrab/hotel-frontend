import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';

import { Booking, PaymentReport, Room } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { BookingsService } from '../../core/services/bookings.service';
import { PaymentsService } from '../../core/services/payments.service';
import { RoomsService } from '../../core/services/rooms.service';
import { apiErrorMessage } from '../../core/utils/api-error';
import { addDaysIso } from '../../core/utils/dates';
import { TenantService } from '../../core/services/tenant.service';
import { IconComponent, IconName } from '../../shared/components/icon/icon.component';
import { CountUpDirective } from '../../shared/directives/count-up.directive';
import { RoomBoard } from './room-board';
import { DetailLink } from '../details/detail-drawer';

/** A KPI card: a number plus the context that makes it meaningful. */
interface Kpi {
  label: string;
  value: number;
  format?: (n: number) => string;
  /** context line under the number */
  detail: string;
  /** 0..1 progress bar, when the number has a natural "out of" */
  progress?: number;
  icon: IconName;
  link: string;
  /** highlighted: something needs the user */
  alert?: boolean;
}

/** Bookings kept for today's view (checked-out ones count toward "departures done"). */
const TODAY_STATUSES = ['pending', 'confirmed', 'checked_in', 'checked_out'];


/**
 * Home screen. Answers: what is happening now, what needs me, what is next.
 * Staff (front desk / admin): occupancy, arrivals and departures with
 * progress, items needing action, and the room board.
 * Accounting: today's revenue. Guest: their upcoming stays.
 * Built only from existing endpoints (bookings, rooms, payments report).
 */
@Component({
  selector: 'app-dashboard',
  imports: [DatePipe, DecimalPipe, NgTemplateOutlet, RouterLink, IconComponent, CountUpDirective, RoomBoard, DetailLink],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly bookings = inject(BookingsService);
  private readonly payments = inject(PaymentsService);
  private readonly roomsApi = inject(RoomsService);
  private readonly tenant = inject(TenantService);

  protected readonly user = this.auth.user;
  protected readonly isStaff = this.auth.hasRole('front_desk', 'hotel_admin');
  protected readonly isFinance = this.auth.hasRole('accounting', 'hotel_admin');
  protected readonly isGuest = this.auth.hasRole('guest');

  protected readonly now = new Date();
  /** the hotel's date, not the browser's */
  protected readonly today = this.tenant.today();
  protected readonly greeting = greetingFor(this.now.getHours());
  protected readonly plain = (n: number) => String(Math.round(n));
  protected readonly firstName = computed(() => (this.user()?.name ?? '').split(' ')[0]);

  /** Bookings whose stay touches today (yesterday..today overlap). */
  protected readonly todays = signal<Booking[]>([]);
  protected readonly rooms = signal<Room[]>([]);
  protected readonly upcoming = signal<Booking[]>([]);
  protected readonly report = signal<PaymentReport | null>(null);
  /** All pending bookings from today on (API total, not only today's). */
  protected readonly pendingTotal = signal(0);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  /** Still to check in today. */
  protected readonly arrivals = computed(() =>
    this.todays().filter((b) => b.check_in === this.today && (b.status === 'pending' || b.status === 'confirmed')),
  );
  protected readonly arrivedToday = computed(() =>
    this.todays().filter((b) => b.check_in === this.today && (b.status === 'checked_in' || b.status === 'checked_out')),
  );
  /** Still to check out today. */
  protected readonly departures = computed(() =>
    this.todays().filter((b) => b.check_out === this.today && b.status === 'checked_in'),
  );
  protected readonly departedToday = computed(() =>
    this.todays().filter((b) => b.check_out === this.today && b.status === 'checked_out'),
  );
  /** Arrival date passed and still not checked in: check in or mark no-show. */
  protected readonly overdue = computed(() =>
    this.todays().filter((b) => b.check_in < this.today && (b.status === 'pending' || b.status === 'confirmed')),
  );
  protected readonly needsAction = computed(() => this.pendingTotal() + this.overdue().length);

  /** Rooms with a stay covering tonight, out of rooms that can be sold. */
  protected readonly occupancy = computed(() => {
    const sellable = this.rooms().filter((r) => r.status === 'available').length;
    const booked = new Set<number>();
    for (const b of this.todays()) {
      if (b.status !== 'checked_out' && b.check_in <= this.today && b.check_out > this.today) {
        b.rooms.forEach((r) => booked.add(r.room_id));
      }
    }
    return { booked: booked.size, sellable, percent: sellable ? Math.round((booked.size / sellable) * 100) : 0 };
  });

  protected readonly kpis = computed<Kpi[]>(() => {
    const kpis: Kpi[] = [];
    if (this.isStaff) {
      const occ = this.occupancy();
      const arrivalsTotal = this.arrivals().length + this.arrivedToday().length;
      const departuresTotal = this.departures().length + this.departedToday().length;
      kpis.push(
        {
          label: 'Occupancy tonight',
          value: occ.percent,
          format: (n) => `${Math.round(n)}%`,
          detail: `${occ.booked} of ${occ.sellable} rooms`,
          progress: occ.percent / 100,
          icon: 'bed',
          link: '/rooms',
        },
        {
          label: 'Arrivals today',
          value: arrivalsTotal,
          detail: `${this.arrivedToday().length} checked in`,
          progress: arrivalsTotal ? this.arrivedToday().length / arrivalsTotal : 0,
          icon: 'arrowIn',
          link: '/bookings',
        },
        {
          label: 'Departures today',
          value: departuresTotal,
          detail: `${this.departedToday().length} checked out`,
          progress: departuresTotal ? this.departedToday().length / departuresTotal : 0,
          icon: 'arrowOut',
          link: '/bookings',
        },
        {
          label: 'Needs action',
          value: this.needsAction(),
          detail: this.needsAction()
            ? `${this.pendingTotal()} to confirm · ${this.overdue().length} overdue arrival${this.overdue().length === 1 ? '' : 's'}`
            : 'All caught up',
          icon: 'clock',
          link: '/bookings',
          alert: this.needsAction() > 0,
        },
      );
    }
    const report = this.report();
    if (this.isFinance && report) {
      const money = new Intl.NumberFormat(undefined, { style: 'currency', currency: this.tenant.currency(), currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 });
      kpis.push({
        label: 'Revenue today',
        value: Number(report.totals.net),
        format: (n) => money.format(n),
        detail: `${report.items.length} transaction${report.items.length === 1 ? '' : 's'} · ${money.format(Number(report.totals.refunded))} refunded`,
        icon: 'wallet',
        link: '/payments',
      });
    }
    return kpis;
  });

  /** One-line summary under the greeting. */
  protected readonly summary = computed(() => {
    if (this.loading()) return '';
    const parts: string[] = [];
    if (this.isStaff) {
      parts.push(`${this.occupancy().percent}% occupied tonight`);
      const n = this.needsAction();
      parts.push(n ? `${n} task${n === 1 ? '' : 's'} need${n === 1 ? 's' : ''} you` : 'nothing needs you');
    } else if (this.isGuest) {
      const n = this.upcoming().length;
      parts.push(n ? `${n} upcoming stay${n === 1 ? '' : 's'}` : 'no upcoming stays');
    } else if (this.report()) {
      parts.push(`${this.report()!.items.length} payment(s) today`);
    }
    return parts.join(' · ');
  });

  ngOnInit(): void {
    this.load();
  }

  /** Loads (or, after a detail drawer closes, reloads) every panel. */
  protected load(): void {
    let pendingCalls = 0;
    const done = () => {
      if (--pendingCalls === 0) this.loading.set(false);
    };
    const fail = (err: unknown) => {
      this.error.set(apiErrorMessage(err, 'Could not load the dashboard.'));
      done();
    };
    const load = <T>(source: Observable<T>, next: (value: T) => void) => {
      pendingCalls++;
      source.subscribe({
        next: (value) => {
          next(value);
          done();
        },
        error: fail,
      });
    };

    if (this.isStaff) {
      load(this.bookings.listAll({ from: addDaysIso(this.today, -1), to: this.today }), (items) =>
        this.todays.set(items.filter((b) => TODAY_STATUSES.includes(b.status))),
      );
      load(this.bookings.list({ status: 'pending', from: this.today, per_page: 1 }), (page) =>
        this.pendingTotal.set(page.pagination.total),
      );
      load(this.roomsApi.rooms(), (rooms) => this.rooms.set(rooms));
    }
    if (this.isGuest) {
      load(this.bookings.list({ from: this.today, per_page: 5 }), (page) =>
        this.upcoming.set(page.items.filter((b) => b.status !== 'cancelled' && b.status !== 'no_show' && b.status !== 'checked_out').reverse()),
      );
    }
    if (this.isFinance) {
      load(this.payments.report(this.today, this.today), (report) => this.report.set(report));
    }
    if (pendingCalls === 0) this.loading.set(false);
  }

  protected roomNumbers(b: Booking): string {
    return b.rooms.map((r) => r.room_number).join(', ');
  }

  protected initials(name: string | undefined): string {
    return (name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');
  }
}

function greetingFor(hour: number): string {
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

