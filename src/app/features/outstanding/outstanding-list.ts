import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { BALANCE_REASON_LABEL, OutstandingPage, OutstandingRow } from '../../core/models/api.models';
import { BookingsService } from '../../core/services/bookings.service';
import { plural } from '../../core/utils/plural';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { EmptyState, ErrorState, PageHeader, Skeleton, StatusPill, Table, TableCard, TableCell, TableColumn } from '../../shared/ui';
import { DetailDrawers } from '../details/detail-link';
import { TenantService } from '../../core/services/tenant.service';

/**
 * Checked-out bookings that still owe money, or are owed a refund
 * (accounting, hotel admin). Most overdue first. A payment recorded on the
 * booking clears it from the list.
 */
@Component({
  selector: 'app-outstanding-list',
  imports: [DatePipe, MoneyPipe, PageHeader, Table, TableCell, TableCard, EmptyState, ErrorState, Skeleton, StatusPill],
  template: `
    <app-page-header title="Outstanding balances" [subtitle]="subtitle()" [crumbs]="[{ label: 'Payments', link: '/payments' }]" />

    <section class="panel">
      @if (loading() && !data()) {
        <app-skeleton variant="rows" [count]="5" />
      } @else if (error()) {
        <app-error-state title="Couldn't load outstanding balances" [error]="error()" (retry)="load()" />
      } @else if (data(); as d) {
        @if (d.items.length) {
          <app-table
            caption="Checked-out bookings with money owed or a refund due"
            [rows]="d.items"
            [columns]="columns"
            [page]="page()"
            [pageSize]="pageSize"
            [total]="d.pagination.total"
            clickable
            (rowClick)="open($event)"
            (pageChange)="goTo($event)"
          >
            <ng-template appCell="booking" let-r>#{{ r.id }} <span class="muted">{{ r.reference }}</span></ng-template>
            <ng-template appCell="balance" let-r>
              @if (+r.balance < 0) {
                <app-status-pill status="refunded" [label]="'Refund due ' + (-r.balance | money: currency())" />
              } @else {
                <strong>{{ r.balance | money: currency() }}</strong>
              }
            </ng-template>
            <ng-template appCell="reason" let-r>
              {{ reasonText(r) }}
              @if (r.note) { <span class="muted"> · {{ r.note }}</span> }
            </ng-template>
            <ng-template appCell="check_out" let-r>{{ r.check_out | date: 'MMM d, y' }}</ng-template>
            <ng-template appCell="expected" let-r>{{ r.expected_payment_date ? (r.expected_payment_date | date: 'MMM d, y') : '—' }}</ng-template>
            <ng-template appCell="overdue" let-r>
              @if (+r.balance > 0 && r.days_overdue > 0) {
                <app-status-pill status="unpaid" [label]="plural(r.days_overdue, 'day')" />
              } @else {
                <span class="muted">—</span>
              }
            </ng-template>
            <ng-template appCard let-r>
              <div class="lc">
                <div class="lc-head">
                  <span class="lc-title">{{ r.guest_name }}</span>
                  <span class="lc-meta">#{{ r.id }}</span>
                  <span class="lc-amount lc-end">
                    @if (+r.balance < 0) { Refund due {{ -r.balance | money: currency() }} } @else { {{ r.balance | money: currency() }} }
                  </span>
                </div>
                <div class="lc-line lc-meta">
                  Out {{ r.check_out | date: 'MMM d' }} · {{ reasonText(r) }}
                  @if (r.expected_payment_date) { · expected {{ r.expected_payment_date | date: 'MMM d' }} }
                  @if (+r.balance > 0 && r.days_overdue > 0) { · {{ plural(r.days_overdue, 'day') }} overdue }
                </div>
              </div>
            </ng-template>
          </app-table>
        } @else {
          <app-empty-state icon="wallet" title="Nothing outstanding" message="Every checked-out booking is paid in full." />
        }
      }
    </section>
  `,
})
export class OutstandingList implements OnInit {
  /** the hotel's currency, passed to the pure money pipe */
  protected readonly currency = inject(TenantService).currency;
  private readonly bookings = inject(BookingsService);
  private readonly drawers = inject(DetailDrawers);
  private readonly money = new MoneyPipe();

  protected readonly pageSize = 50;
  protected readonly page = signal(1);
  protected readonly data = signal<OutstandingPage | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<unknown>(null);
  protected readonly plural = plural;

  protected readonly subtitle = computed(() => {
    const t = this.data()?.totals;
    if (!t) return null;
    const parts = [`${this.money.transform(t.owed, this.currency())} owed`];
    if (+t.refunds_due > 0) parts.push(`${this.money.transform(t.refunds_due, this.currency())} to refund`);
    return `${plural(t.bookings, 'booking')} · ${parts.join(' · ')}`;
  });

  protected readonly columns: TableColumn<OutstandingRow>[] = [
    { key: 'guest_name', label: 'Guest' },
    { key: 'booking', label: 'Booking', value: (r) => r.id },
    { key: 'check_out', label: 'Checked out', secondary: true },
    { key: 'balance', label: 'Amount', align: 'end', value: (r) => Number(r.balance) },
    { key: 'reason', label: 'Reason', value: (r) => this.reasonText(r) },
    { key: 'expected', label: 'Expected', value: (r) => r.expected_payment_date ?? '' },
    { key: 'overdue', label: 'Overdue', align: 'end', value: (r) => r.days_overdue },
  ];

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.bookings.outstanding(this.page(), this.pageSize).subscribe({
      next: (d) => {
        this.data.set(d);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(err);
        this.loading.set(false);
      },
    });
  }

  protected goTo(page: number): void {
    this.page.set(page);
    this.load();
  }

  /** checked out before reasons were recorded: "—" */
  protected reasonText(r: OutstandingRow): string {
    return r.reason ? BALANCE_REASON_LABEL[r.reason] : '—';
  }

  protected open(r: OutstandingRow): void {
    this.drawers.open('booking', r.id).subscribe(() => this.load());
  }
}
