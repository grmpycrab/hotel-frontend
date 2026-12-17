import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BALANCE_REASON_LABEL, BalanceReason, Booking, PaymentMethod } from '../../../core/models/api.models';
import { AuthService } from '../../../core/services/auth.service';
import { BookingsService } from '../../../core/services/bookings.service';
import { TenantService } from '../../../core/services/tenant.service';
import { apiFieldErrors } from '../../../core/utils/api-error';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { Button, Control, Field, friendlyError, PreviewLock, ToastService } from '../../../shared/ui';

/**
 * Check-out for a checked-in booking: total, paid and balance up front.
 * Nothing owed: "Check out". Money owed: "Collect ₱X and check out"
 * (records the payment and checks out in one request) as the main action,
 * and "Check out with balance" (reason required) as the exception, open to
 * hotel admins and, when the hotel allows it, front desk. The API enforces
 * both; `frontDeskMayLeaveBalance` only decides what the button says.
 */
@Component({
  selector: 'app-checkout-panel',
  imports: [FormsModule, MoneyPipe, Button, Control, Field, PreviewLock],
  template: `
    <dl class="figures">
      <div><dt>Total</dt><dd>{{ total() | money: currency() }}</dd></div>
      <div><dt>Paid</dt><dd>{{ paid() | money: currency() }}</dd></div>
      <div class="balance" [class.due]="balance() > 0">
        <dt>Balance</dt>
        <dd>{{ balance() | money: currency() }}</dd>
      </div>
    </dl>

    @if (error(); as message) {
      <p class="error" role="alert">{{ message }}</p>
    }

    @switch (mode()) {
      @case ('collect') {
        <form class="sub" (ngSubmit)="collect()">
          <h4>Collect {{ balance() | money: currency() }}</h4>
          <div class="grid">
            <app-field label="Method">
              <select appControl name="method" [(ngModel)]="method">
                @for (m of methods; track m) {
                  <option [value]="m">{{ m === 'gcash' ? 'GCash' : m.replace('_', ' ') }}</option>
                }
              </select>
            </app-field>
            <app-field label="Reference no." optional [error]="fieldErrors()['payment.reference_no']">
              <input appControl name="reference_no" maxlength="100" [(ngModel)]="referenceNo" />
            </app-field>
          </div>
          <div class="actions">
            <button appButton appPreviewLock type="submit" [loading]="busy()">Record {{ balance() | money: currency() }} and check out</button>
            <button appButton variant="ghost" type="button" [disabled]="busy()" (click)="mode.set(null)">Cancel</button>
          </div>
        </form>
      }
      @case ('balance') {
        <form class="sub" (ngSubmit)="leaveBalance()">
          <h4>Check out with {{ balance() | money: currency() }} owed</h4>
          <fieldset class="reasons" [attr.aria-invalid]="!!fieldErrors()['reason']">
            <legend>Reason</legend>
            @for (r of reasons; track r) {
              <label><input type="radio" name="reason" [value]="r" [(ngModel)]="reason" /> {{ reasonLabel[r] }}</label>
            }
            @if (fieldErrors()['reason']; as e) { <p class="field-error">{{ e }}</p> }
          </fieldset>
          <div class="grid">
            <app-field label="Note" [optional]="reason !== 'other'" [error]="fieldErrors()['note']">
              <input appControl name="note" maxlength="500" [(ngModel)]="note" />
            </app-field>
            <app-field label="Expected payment" optional [error]="fieldErrors()['expected_payment_date']">
              <input appControl type="date" name="expected" [min]="today" [(ngModel)]="expected" />
            </app-field>
          </div>
          <div class="actions">
            <button appButton appPreviewLock variant="secondary" type="submit" [loading]="busy()">Check out with balance</button>
            <button appButton variant="ghost" type="button" [disabled]="busy()" (click)="mode.set(null)">Cancel</button>
          </div>
        </form>
      }
      @default {
        <div class="actions">
          @if (balance() > 0) {
            <button appButton appPreviewLock type="button" (click)="open('collect')">Collect {{ balance() | money: currency() }} and check out</button>
            <button
              appButton
              appPreviewLock
              variant="secondary"
              type="button"
              [disabled]="!mayLeaveBalance()"
              [attr.title]="mayLeaveBalance() ? null : notAllowed"
              [attr.aria-describedby]="mayLeaveBalance() ? null : 'balance-locked'"
              (click)="open('balance')"
            >
              Check out with balance
            </button>
            @if (!mayLeaveBalance()) {
              <p class="reason-text" id="balance-locked">{{ notAllowed }}</p>
            }
          } @else {
            <button appButton appPreviewLock type="button" [loading]="busy()" (click)="checkOut()">Check out</button>
          }
        </div>
      }
    }
  `,
  styles: `
    :host { display: grid; gap: var(--space-3); }
    .figures { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-3); margin: 0; }
    .figures div { display: grid; gap: var(--space-1); }
    dt { color: var(--text-secondary); font: var(--type-label); }
    dd { margin: 0; font: var(--type-section); }
    .balance dd { font: var(--type-key); }
    .balance.due dd { color: var(--danger-text); }
    .error { margin: 0; color: var(--danger-text); }
    .actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); }
    .reason-text { flex-basis: 100%; margin: 0; color: var(--text-secondary); font: var(--type-meta); }
    .sub { display: grid; gap: var(--space-3); padding: var(--space-4); border-radius: var(--radius-control); background: var(--surface-muted); }
    h4 { margin: 0; font: var(--type-item); }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: 0 var(--space-3); }
    .reasons { display: grid; gap: var(--space-1); margin: 0; padding: 0; border: none; }
    legend { margin-bottom: var(--space-1); color: var(--text-secondary); font-size: var(--text-sm); font-weight: var(--weight-medium); }
    .reasons label { display: flex; align-items: center; gap: var(--space-2); min-height: 2rem; }
    .field-error { margin: 0; color: var(--danger-text); font: var(--type-meta); }
    @media (max-width: 480px) { .figures { grid-template-columns: 1fr 1fr; } .balance { grid-column: 1 / -1; } }
  `,
})
export class CheckoutPanel {
  /** the hotel's currency, passed to the pure money pipe */
  protected readonly currency = inject(TenantService).currency;
  readonly booking = input.required<Booking>();
  /** the hotel lets front desk check out with a balance (hotel admins always may) */
  readonly frontDeskMayLeaveBalance = input(false);
  readonly checkedOut = output<Booking>();

  private readonly bookings = inject(BookingsService);
  private readonly toast = inject(ToastService);
  private readonly isAdmin = inject(AuthService).hasRole('hotel_admin');
  protected readonly today = inject(TenantService).today();

  protected readonly total = computed(() => Number(this.booking().total_price));
  protected readonly balance = computed(() => Number(this.booking().balance_due ?? this.booking().total_price));
  protected readonly paid = computed(() => this.total() - this.balance());
  protected readonly mayLeaveBalance = computed(() => this.isAdmin || this.frontDeskMayLeaveBalance());
  protected readonly notAllowed = "Your hotel doesn't allow front desk to check out with a balance. Ask a hotel admin.";

  protected readonly mode = signal<'collect' | 'balance' | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly fieldErrors = signal<Record<string, string>>({});

  protected readonly methods: PaymentMethod[] = ['cash', 'card', 'gcash', 'bank_transfer', 'other'];
  protected readonly reasons = Object.keys(BALANCE_REASON_LABEL) as BalanceReason[];
  protected readonly reasonLabel = BALANCE_REASON_LABEL;
  protected method: PaymentMethod = 'cash';
  protected referenceNo = '';
  protected reason: BalanceReason | null = null;
  protected note = '';
  protected expected = '';

  protected open(mode: 'collect' | 'balance'): void {
    this.error.set(null);
    this.fieldErrors.set({});
    this.mode.set(mode);
  }

  protected checkOut(): void {
    this.send({});
  }

  protected collect(): void {
    this.send({
      payment: { amount: this.balance().toFixed(2), method: this.method, reference_no: this.referenceNo.trim() || undefined },
    });
  }

  protected leaveBalance(): void {
    const errors: Record<string, string> = {};
    if (!this.reason) errors['reason'] = 'Choose a reason.';
    else if (this.reason === 'other' && !this.note.trim()) errors['note'] = 'Say why when the reason is "Other".';
    this.fieldErrors.set(errors);
    if (!this.reason || Object.keys(errors).length) return;
    this.send({
      with_balance: true,
      reason: this.reason,
      note: this.note.trim() || undefined,
      expected_payment_date: this.expected || undefined,
    });
  }

  private send(body: Parameters<BookingsService['checkOut']>[1]): void {
    this.busy.set(true);
    this.error.set(null);
    this.bookings.checkOut(this.booking().id, body).subscribe({
      next: (booking) => {
        this.busy.set(false);
        this.mode.set(null);
        const owed = Number(booking.balance_due ?? 0);
        this.toast.success(owed > 0 ? 'Checked out. The balance stays on the outstanding list.' : 'Guest checked out.');
        this.checkedOut.emit(booking);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.fieldErrors.set(apiFieldErrors(err));
        this.error.set(friendlyError(err));
      },
    });
  }
}
