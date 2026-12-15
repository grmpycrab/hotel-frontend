import { formatCurrency, getCurrencySymbol } from '@angular/common';
import { inject, LOCALE_ID, Pipe, PipeTransform } from '@angular/core';

/**
 * Formats an amount in an explicit currency (the public hotel page has no
 * signed-in tenant, so the `money` pipe can't know the currency).
 *
 *   {{ room.base_rate | price: hotel.currency }}          -> ₱2,500.00
 *   {{ room.base_rate | price: hotel.currency : '1.0-0' }} -> ₱2,500
 */
@Pipe({ name: 'price' })
export class PricePipe implements PipeTransform {
  private readonly locale = inject(LOCALE_ID);

  transform(value: string | number | null | undefined, currency: string, digits = '1.2-2'): string {
    if (value === null || value === undefined || value === '') {
      return '';
    }
    return formatCurrency(Number(value), this.locale, getCurrencySymbol(currency, 'narrow', this.locale), currency, digits);
  }
}
