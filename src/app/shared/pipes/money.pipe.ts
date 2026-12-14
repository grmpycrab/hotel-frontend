import { formatCurrency, getCurrencySymbol } from '@angular/common';
import { inject, LOCALE_ID, Pipe, PipeTransform } from '@angular/core';

import { TenantService } from '../../core/services/tenant.service';

/**
 * Formats an amount in the signed-in hotel's currency (tenant setting).
 * Not pure: it re-renders once the hotel's settings arrive.
 *   {{ booking.total_price | money }}            -> ₱17,100.00
 *   {{ 48250 | money: '1.0-0' }}                 -> ₱48,250
 */
@Pipe({ name: 'money', pure: false })
export class MoneyPipe implements PipeTransform {
  private readonly tenant = inject(TenantService);
  private readonly locale = inject(LOCALE_ID);

  transform(value: number | string | null | undefined, digits = '1.2-2'): string {
    if (value === null || value === undefined || value === '') return '';
    const amount = typeof value === 'number' ? value : Number(value);
    if (Number.isNaN(amount)) return '';
    const code = this.tenant.currency();
    return formatCurrency(amount, this.locale, getCurrencySymbol(code, 'narrow', this.locale), code, digits);
  }
}
