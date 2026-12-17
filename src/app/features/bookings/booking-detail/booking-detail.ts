import { DatePipe } from '@angular/common';
import { facts, plural } from '../../../core/utils/plural';
import { booleanAttribute, Component, computed, ElementRef, HostListener, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';

import { BALANCE_REASON_LABEL, Booking, PaymentMethod, PaymentSummary, PaymentType } from '../../../core/models/api.models';
import { CheckoutPanel } from './checkout-panel';

const TYPE_LABEL: Record<PaymentType, string> = { deposit: 'Deposit', balance: 'Balance payment', full: 'Full payment', refund: 'Refund' };
import { AuthService } from '../../../core/services/auth.service';
import { BookingAction, BookingsService } from '../../../core/services/bookings.service';
import { TenantService } from '../../../core/services/tenant.service';
import { ActionButton, BookingActions } from '../booking-actions';
import { apiFieldErrors } from '../../../core/utils/api-error';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { daysBetween } from '../../../core/utils/dates';
import {
  Avatar,
  Button,
  Control,
  Dialogs,
  EmptyState,
  ErrorState,
  Field,
  MenuItem,
  OverflowMenu,
  PageHeader,
  PreviewLock,
  Skeleton,
  StatusPill,
  ToastService,
  formError,
  friendlyError,
  HasUnsavedChanges,
} from '../../../shared/ui';

/** fields this form shows API errors next to (see formError) */
const FIELDS = ['amount'];

/**
 * One reservation: its rooms, status actions for the signed-in role, and
 * (for accounting / hotel_admin) payments and refunds. Date rules such as
 * "check-in only during the stay" are enforced by the API and shown as
 * its error message.
 */
@Component({
  selector: 'app-booking-detail',
  imports: [
    MoneyPipe,
    DatePipe,
    FormsModule,
    PageHeader,
    PreviewLock,
    Avatar,
    Button,
    Control,
    EmptyState,
    ErrorState,
    Field,
    OverflowMenu,
    Skeleton,
    StatusPill,
    CheckoutPanel,
  ],
  styleUrl: './booking-detail.scss',
  templateUrl: './booking-detail.html',
})
export class BookingDetail implements OnInit, HasUnsavedChanges {
  /** the hotel's currency, passed to the pure money pipe */
  protected readonly currency = inject(TenantService).currency;
  /** route param, bound via withComponentInputBinding() */
  readonly id = input.required<string>();
  /** shown inside a detail drawer: no page header (the drawer has its own title) */
  readonly embedded = input(false, { transform: booleanAttribute });

  private readonly bookings = inject(BookingsService);
  private readonly auth = inject(AuthService);
  private readonly actions = inject(BookingActions);
  private readonly dialogs = inject(Dialogs);
  private readonly toast = inject(ToastService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** opened as /bookings/{id}#payment (Record payment picker): go straight to the form */
  private readonly toPaymentForm = inject(ActivatedRoute, { optional: true })?.snapshot.fragment === 'payment';

  /** refunds are finance-only */
  protected readonly isFinance = this.auth.hasRole('accounting', 'hotel_admin');
  /** front desk takes payments at check-in and check-out */
  protected readonly seesPayments = this.auth.hasRole('accounting', 'hotel_admin', 'front_desk');
  protected readonly isStaff = this.auth.hasRole('front_desk', 'hotel_admin');
  protected readonly tenant = inject(TenantService);

  protected readonly methods: PaymentMethod[] = ['cash', 'card', 'gcash', 'bank_transfer', 'other'];
  protected readonly types: PaymentType[] = this.isFinance ? ['deposit', 'balance', 'full', 'refund'] : ['deposit', 'balance', 'full'];
  protected readonly typeLabel = TYPE_LABEL;
  protected readonly reasonLabel = BALANCE_REASON_LABEL;
  /** what is owed (negative: refund due), from the booking or, fresher, the payment summary */
  protected readonly balance = computed(() => Number(this.payments()?.balance_due ?? this.booking()?.balance_due ?? 0));

  protected readonly booking = signal<Booking | null>(null);
  protected readonly payments = signal<PaymentSummary | null>(null);
  private readonly money = new MoneyPipe();
  /** nights and what is still owed (finance roles see payments) */
  protected readonly subtitle = computed(() => {
    const b = this.booking();
    if (!b) return null;
    const p = this.payments();
    const owed = p ? (+p.balance_due > 0 ? `${this.money.transform(p.balance_due, this.currency())} due` : 'Paid in full') : null;
    return facts(plural(daysBetween(b.check_in, b.check_out), 'night'), b.rooms.length > 1 ? plural(b.rooms.length, 'room') : null, owed);
  });
  protected readonly loading = signal(true);
  protected readonly busy = signal<BookingAction | 'payment' | null>(null);
  /** load failure (whole screen) */
  protected readonly loadError = signal<unknown>(null);
  /** failed action or payment (shown above the actions) */
  protected readonly error = signal<string | null>(null);
  protected readonly fieldErrors = signal<Record<string, string>>({});

  protected payment = { amount: '', method: 'cash' as PaymentMethod, type: 'deposit' as PaymentType, reference_no: '' };

  /** An amount or reference typed into the payment form and not yet recorded. */
  hasUnsavedChanges(): boolean {
    return this.busy() !== 'payment' && (String(this.payment.amount ?? '').trim() !== '' || String(this.payment.reference_no ?? '').trim() !== '');
  }

  /** Browser close / reload with an unrecorded payment asks first. */
  @HostListener('window:beforeunload', ['$event'])
  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges()) event.preventDefault();
  }

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.bookings.get(this.bookingId()).subscribe({
      next: (booking) => {
        this.booking.set(booking);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loadError.set(err);
        this.loading.set(false);
      },
    });

    if (this.seesPayments) {
      this.bookings.payments(this.bookingId()).subscribe({
        next: (summary) => {
          this.payments.set(summary);
          if (this.toPaymentForm && !this.embedded()) setTimeout(() => this.focusPaymentForm());
        },
        error: (err: unknown) => this.error.set(friendlyError(err)),
      });
    }
  }

  private focusPaymentForm(): void {
    const form = this.host.nativeElement.querySelector<HTMLElement>('#payment');
    form?.scrollIntoView({ block: 'start' });
    form?.querySelector<HTMLInputElement>('input[name=amount]')?.focus({ preventScroll: true });
  }

  private readonly today = inject(TenantService).today();

  /** the next step as the primary button; the rest (cancel, no-show in red) in the "⋯" menu */
  protected nextStep(booking: Booking): ActionButton | null {
    return this.actions.split(booking, this.today).next;
  }

  protected moreActions(booking: Booking): MenuItem<BookingAction>[] {
    return this.actions.split(booking, this.today).more.map((a) => ({ key: a.action, label: a.label, danger: !!a.confirm }));
  }

  protected runKey(booking: Booking, action: BookingAction): void {
    const button = this.actions.find(booking, action);
    if (button) this.run(button);
  }

  protected run(button: ActionButton): void {
    const booking = this.booking();
    if (!booking) return;
    this.busy.set(button.action);
    this.error.set(null);
    this.actions.run(booking, button).subscribe({
      next: (updated) => this.booking.set({ ...booking, ...updated }),
      error: (err: unknown) => {
        this.error.set(friendlyError(err));
        this.busy.set(null);
      },
      complete: () => this.busy.set(null),
    });
  }

  /** Paid / partial / unpaid / refunded, from the payment totals. */
  protected paymentStatus(p: PaymentSummary): string {
    const paid = Number(p.net_paid);
    if (p.items.some((i) => i.type === 'refund') && paid <= 0) return 'refunded';
    if (Number(p.balance_due) <= 0) return 'paid';
    return paid > 0 ? 'partial' : 'unpaid';
  }

  protected recordPayment(): void {
    if (this.payment.type !== 'refund') {
      this.savePayment();
      return;
    }
    const b = this.booking();
    this.dialogs
      .confirm({
        title: 'Record a refund?',
        message: 'The refund is subtracted from what the guest has paid.',
        affects: [`Booking #${this.bookingId()}${b?.guest_name ? ' · ' + b.guest_name : ''}`, `Refund ${this.payment.amount}`],
        confirmLabel: 'Record refund',
      })
      .subscribe((ok) => ok && this.savePayment());
  }

  private savePayment(): void {
    this.busy.set('payment');
    this.error.set(null);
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
          this.booking.update((b) => (b ? { ...b, balance_due: summary.balance_due } : b));
          this.toast.success(this.payment.type === 'refund' ? 'Refund recorded.' : 'Payment recorded.');
          this.payment = { ...this.payment, amount: '', reference_no: '' };
          this.busy.set(null);
        },
        error: (err: unknown) => {
          this.fieldErrors.set(apiFieldErrors(err));
          this.error.set(formError(err, this.fieldErrors(), FIELDS));
          this.busy.set(null);
        },
      });
  }

  /** after the checkout panel: new status and balance, fresh payment list */
  protected checkedOut(updated: Booking): void {
    this.booking.update((b) => (b ? { ...b, ...updated } : updated));
    if (this.seesPayments) this.bookings.payments(this.bookingId()).subscribe({ next: (s) => this.payments.set(s), error: () => undefined });
  }

  private bookingId(): number {
    return Number(this.id());
  }
}
