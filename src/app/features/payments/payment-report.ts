import { DatePipe, formatDate } from '@angular/common';
import { plural } from '../../core/utils/plural';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';

import { Payment, PaymentMethod, PaymentTotals } from '../../core/models/api.models';
import { PaymentsService } from '../../core/services/payments.service';
import { TenantService } from '../../core/services/tenant.service';
import { apiFieldErrors } from '../../core/utils/api-error';
import { addDaysIso, daysBetween } from '../../core/utils/dates';
import { IconComponent, IconName } from '../../shared/components/icon/icon.component';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import {
  Button,
  EmptyState,
  ErrorState,
  FilterChip,
  FilterChips,
  friendlyError,
  KpiCard,
  PageHeader,
  StatusPill,
  Table,
  TableCell,
  TableColumn,
  ToastService,
  TableCard,
  Dialogs,
  Fab,
  PreviewLock,
} from '../../shared/ui';
import { AuthService } from '../../core/services/auth.service';
import { RecordPaymentPicker } from './record-payment-picker';
import { DetailDrawers } from '../details/detail-link';
import { DayTotal, RevenueChart } from './revenue-chart';

type Preset = 'month' | '7d' | '30d' | 'custom';

const PAGE_SIZE = 50;

const METHOD: Record<PaymentMethod, { label: string; icon: IconName }> = {
  cash: { label: 'Cash', icon: 'cash' },
  card: { label: 'Card', icon: 'card' },
  gcash: { label: 'GCash', icon: 'phone' },
  bank_transfer: { label: 'Bank transfer', icon: 'building' },
  other: { label: 'Other', icon: 'wallet' },
};

/** accounting / hotel_admin: payments and refunds received in a date range. */
@Component({
  selector: 'app-payment-report',
  imports: [
    TableCard,
    DatePipe,
    FormsModule,
    IconComponent,
    MoneyPipe,
    Button,
    EmptyState,
    ErrorState,
    FilterChips,
    KpiCard,
    PageHeader,
    StatusPill,
    Table,
    TableCell,
    RevenueChart,
    Fab,
    PreviewLock,
  ],
  templateUrl: './payment-report.html',
  styleUrl: './payment-report.scss',
})
export class PaymentReport implements OnInit {
  /** the hotel's currency, passed to the pure money pipe */
  protected readonly currency = inject(TenantService).currency;
  private readonly payments = inject(PaymentsService);
  private readonly drawers = inject(DetailDrawers);
  private readonly toast = inject(ToastService);
  private readonly dialogs = inject(Dialogs);
  private readonly auth = inject(AuthService);
  /** the phone FAB is accounting's; hotel admins use the header button */
  protected readonly isAccounting = this.auth.hasRole('accounting');
  private readonly money = new MoneyPipe();
  protected readonly today = inject(TenantService).today();

  protected readonly presets: FilterChip[] = [
    { value: 'month', label: 'This month' },
    { value: '7d', label: 'Last 7 days' },
    { value: '30d', label: 'Last 30 days' },
    { value: 'custom', label: 'Custom' },
  ];
  protected presetSelection: string[] = ['month'];
  protected readonly preset = signal<Preset>('month');
  protected range = { from: this.today.slice(0, 8) + '01', to: this.today };
  /** the range of the totals on screen (range is the form, before Show) */
  protected readonly shownRange = signal({ ...this.range });

  /** the page of rows shown, and totals / per-day sums for the whole range */
  protected readonly rows = signal<Payment[] | null>(null);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly pageSize = PAGE_SIZE;
  protected readonly summary = signal<PaymentTotals | null>(null);
  /** Monday of this week to today, for the summary strip */
  protected readonly week = signal<PaymentTotals | null>(null);
  protected readonly exporting = signal(false);
  protected readonly loading = signal(true);
  protected readonly error = signal<unknown>(null);
  protected readonly fieldErrors = signal<Record<string, string>>({});

  protected readonly columns: TableColumn<Payment>[] = [
    { key: 'paid_at', label: 'Date', sortable: true },
    { key: 'booking_id', label: 'Booking', sortable: true },
    { key: 'type', label: 'Type' },
    { key: 'method', label: 'Method', value: (p) => METHOD[p.method]?.label ?? p.method },
    { key: 'reference_no', label: 'Reference', value: (p) => p.reference_no ?? '' },
    { key: 'amount', label: 'Amount', align: 'end', sortable: true, value: (p) => signed(p) },
  ];

  private readonly weekStart = (() => {
    const dow = (new Date(`${this.today}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
    return addDaysIso(this.today, -dow);
  })();

  private readonly todayRow = computed(() => this.week()?.days.find((d) => d.day === this.today));
  /** the period shown and how many payments it holds */
  protected readonly subtitle = computed(() => {
    const s = this.summary();
    if (!s) return null;
    const range = `${formatDate(this.shownRange().from, 'MMM d', 'en-US')} – ${formatDate(this.shownRange().to, 'MMM d, y', 'en-US')}`;
    return `${range} · ${plural(s.totals.count, 'payment')}`;
  });

  protected readonly todayNet = computed(() => Number(this.todayRow()?.net ?? 0));
  protected readonly todayCount = computed(() => this.todayRow()?.count ?? 0);
  protected readonly weekNet = computed(() => Number(this.week()?.totals.net ?? 0));

  protected readonly daily = computed<DayTotal[]>(() => {
    const r = this.summary();
    if (!r) return [];
    const byDay = new Map(r.days.map((d) => [d.day, Number(d.net)]));
    const n = daysBetween(this.range.from, this.range.to) + 1;
    return Array.from({ length: Math.max(0, Math.min(n, 366)) }, (_, i) => {
      const date = addDaysIso(this.range.from, i);
      return { date, net: byDay.get(date) ?? 0 };
    });
  });

  protected readonly fmt = (n: number) => this.money.transform(n, this.currency());
  protected readonly typeLabel: Record<string, string> = { deposit: 'Deposit', balance: 'Balance payment', full: 'Full payment', refund: 'Refund' };

  ngOnInit(): void {
    this.load();
  }

  protected choosePreset(selection: string[]): void {
    const preset = (selection[0] ?? this.preset()) as Preset;
    this.presetSelection = [preset];
    this.preset.set(preset);
    if (preset === 'month') this.range = { from: this.today.slice(0, 8) + '01', to: this.today };
    if (preset === '7d') this.range = { from: addDaysIso(this.today, -6), to: this.today };
    if (preset === '30d') this.range = { from: addDaysIso(this.today, -29), to: this.today };
    if (preset !== 'custom') this.load();
  }

  /** rows, totals and the week strip; a new range starts at page 1 */
  protected load(page = 1): void {
    this.loading.set(true);
    this.error.set(null);
    this.fieldErrors.set({});
    this.page.set(page);
    const { from, to } = this.range;
    forkJoin({
      rows: this.payments.list(from, to, page, PAGE_SIZE),
      summary: this.payments.summary(from, to),
      week: this.payments.summary(this.weekStart, this.today),
    }).subscribe({
      next: ({ rows, summary, week }) => {
        this.shownRange.set({ from, to });
        this.rows.set(rows.items);
        this.total.set(rows.pagination.total);
        this.summary.set(summary);
        this.week.set(week);
        this.loading.set(false);
      },
      error: (err: unknown) => this.fail(err),
    });
  }

  /** another page of rows; the totals and chart stay */
  protected goTo(page: number): void {
    this.page.set(page);
    this.loading.set(true);
    this.payments.list(this.range.from, this.range.to, page, PAGE_SIZE).subscribe({
      next: (rows) => {
        this.rows.set(rows.items);
        this.total.set(rows.pagination.total);
        this.loading.set(false);
      },
      error: (err: unknown) => this.fail(err),
    });
  }

  private fail(err: unknown): void {
    const fields = apiFieldErrors(err);
    this.fieldErrors.set(fields);
    // a bad date range is shown on the inputs, not as a failed page
    this.error.set(Object.keys(fields).length ? null : err);
    this.loading.set(false);
  }

  protected method(m: PaymentMethod) {
    return METHOD[m] ?? { label: m, icon: 'wallet' as IconName };
  }

  protected open(p: Payment): void {
    this.drawers.open('booking', p.booking_id).subscribe(() => this.load(this.page()));
  }

  /** CSV of every payment in the range (not only this page); opens in Excel. */
  /** pick the booking, then record on its payment form */
  protected recordPayment(): void {
    this.dialogs.drawer(RecordPaymentPicker);
  }

  protected exportCsv(): void {
    const { from, to } = this.range;
    this.exporting.set(true);
    this.payments.exportCsv(from, to).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `payments_${from}_${to}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        this.exporting.set(false);
      },
      error: (err: unknown) => {
        this.exporting.set(false);
        this.toast.error(friendlyError(err));
      },
    });
  }
}

function signed(p: Payment): number {
  return p.type === 'refund' ? -Number(p.amount) : Number(p.amount);
}
