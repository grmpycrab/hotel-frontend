import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { PaymentReport as Report } from '../../core/models/api.models';
import { PaymentsService } from '../../core/services/payments.service';
import { apiErrorMessage, apiFieldErrors } from '../../core/utils/api-error';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { TenantService } from '../../core/services/tenant.service';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { PageHeader } from '../../shared/ui';
import { DetailLink } from '../details/detail-drawer';

/** accounting / hotel_admin: payments and refunds received in a date range. */
@Component({
  selector: 'app-payment-report',
  imports: [MoneyPipe, DatePipe, FormsModule, IconComponent, PageHeader, DetailLink],
  templateUrl: './payment-report.html',
})
export class PaymentReport implements OnInit {
  private readonly payments = inject(PaymentsService);

  private readonly hotelToday = inject(TenantService).today();
  /** this month so far, in the hotel's time zone */
  protected range = { from: this.hotelToday.slice(0, 8) + '01', to: this.hotelToday };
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
