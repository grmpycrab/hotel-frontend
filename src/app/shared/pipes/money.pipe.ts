import { formatCurrency, getCurrencySymbol } from '@angular/common';
import { inject, LOCALE_ID, Pipe, PipeTransform } from '@angular/core';

/**
 * Formats an amount in a currency. Pure: pass the hotel's currency signal's
 * value, so the pipe re-runs when the hotel's settings arrive and never
 * otherwise. Components expose it as
 *   protected readonly currency = inject(TenantService).currency;
 *   {{ booking.total_price | money: currency() }}            -> ₱17,100.00
 *   {{ 48250 | money: currency() : '1.0-0' }}                 -> ₱48,250
 */
@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  private readonly locale = inject(LOCALE_ID);

  transform(value: number | string | null | undefined, currency: string, digits = '1.2-2'): string {
    if (value === null || value === undefined || value === '') return '';
    const amount = typeof value === 'number' ? value : Number(value);
    if (Number.isNaN(amount)) return '';
    return formatCurrency(amount, this.locale, getCurrencySymbol(currency, 'narrow', this.locale), currency, digits);
  }
}
