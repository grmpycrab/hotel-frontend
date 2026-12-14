import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { PaymentReport as Report } from '../../core/models/api.models';
import { PaymentsService } from '../../core/services/payments.service';
import { apiErrorMessage, apiFieldErrors } from '../../core/utils/api-error';
import { IconComponent } from '../../shared/components/icon/icon.component';

/** accounting / hotel_admin: payments and refunds received in a date range. */
@Component({
  selector: 'app-payment-report',
  imports: [CurrencyPipe, DatePipe, FormsModule, RouterLink, IconComponent],
  templateUrl: './payment-report.html',
})
export class PaymentReport implements OnInit {
  private readonly payments = inject(PaymentsService);

  protected range = { from: firstOfMonth(), to: isoDate(new Date()) };
  protected readonly report = signal<Report | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly fieldErrors = signal<Record<string, string>>({});

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.fieldErrors.set({});
    this.payments.report(this.range.from, this.range.to).subscribe({
      next: (report) => {
        this.report.set(report);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(apiErrorMessage(err, 'Could not load the report.'));
        this.fieldErrors.set(apiFieldErrors(err));
        this.loading.set(false);
      },
    });
  }
}

function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function firstOfMonth(): string {
  const d = new Date();
  return isoDate(new Date(d.getFullYear(), d.getMonth(), 1));
}
