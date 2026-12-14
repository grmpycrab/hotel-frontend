import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';

import { Payment, PaymentMethod, PaymentReport as Report } from '../../core/models/api.models';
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
  KpiCard,
  PageHeader,
  Skeleton,
  StatusPill,
  Table,
  TableCell,
  TableColumn,
} from '../../shared/ui';
import { DetailDrawers } from '../details/detail-drawer';
import { DayTotal, RevenueChart } from './revenue-chart';

type Preset = 'month' | '7d' | '30d' | 'custom';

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
    Skeleton,
    StatusPill,
    Table,
    TableCell,
    RevenueChart,
  ],
  templateUrl: './payment-report.html',
  styleUrl: './payment-report.scss',
})
export class PaymentReport implements OnInit {
  private readonly payments = inject(PaymentsService);
  private readonly drawers = inject(DetailDrawers);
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

  protected readonly report = signal<Report | null>(null);
  /** Monday of this week to today, for the summary strip */
  protected readonly week = signal<Report | null>(null);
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

  protected readonly todayNet = computed(() => net((this.week()?.items ?? []).filter((p) => p.paid_at.startsWith(this.today))));
  protected readonly todayCount = computed(() => (this.week()?.items ?? []).filter((p) => p.paid_at.startsWith(this.today)).length);
  protected readonly weekNet = computed(() => Number(this.week()?.totals.net ?? 0));

  protected readonly daily = computed<DayTotal[]>(() => {
    const r = this.report();
    if (!r) return [];
    const byDay = new Map<string, number>();
    for (const p of r.items) byDay.set(p.paid_at.slice(0, 10), (byDay.get(p.paid_at.slice(0, 10)) ?? 0) + signed(p));
    const n = daysBetween(this.range.from, this.range.to) + 1;
    return Array.from({ length: Math.max(0, Math.min(n, 366)) }, (_, i) => {
      const date = addDaysIso(this.range.from, i);
      return { date, net: byDay.get(date) ?? 0 };
    });
  });

  protected readonly fmt = (n: number) => this.money.transform(n);
  protected readonly typeLabel: Record<string, string> = { deposit: 'Deposit', full: 'Full payment', refund: 'Refund' };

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

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.fieldErrors.set({});
    forkJoin({
      report: this.payments.report(this.range.from, this.range.to),
      week: this.payments.report(this.weekStart, this.today),
    }).subscribe({
      next: ({ report, week }) => {
        this.report.set(report);
        this.week.set(week);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        const fields = apiFieldErrors(err);
        this.fieldErrors.set(fields);
        // a bad date range is shown on the inputs, not as a failed page
        this.error.set(Object.keys(fields).length ? null : err);
        this.loading.set(false);
      },
    });
  }

  protected method(m: PaymentMethod) {
    return METHOD[m] ?? { label: m, icon: 'wallet' as IconName };
  }

  protected open(p: Payment): void {
    this.drawers.open('booking', p.booking_id).subscribe(() => this.load());
  }

  /** CSV of the rows shown; opens in Excel. */
  protected exportCsv(): void {
    const r = this.report();
    if (!r) return;
    const rows = [
      ['Date', 'Booking', 'Type', 'Method', 'Reference', 'Amount'],
      ...r.items.map((p) => [p.paid_at, String(p.booking_id), p.type, this.method(p.method).label, p.reference_no ?? '', signed(p).toFixed(2)]),
    ];
    const csv = rows.map((row) => row.map((c) => `"${c.replaceAll('"', '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `payments_${this.range.from}_${this.range.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
}

function signed(p: Payment): number {
  return p.type === 'refund' ? -Number(p.amount) : Number(p.amount);
}

function net(items: Payment[]): number {
  return items.reduce((sum, p) => sum + signed(p), 0);
}
