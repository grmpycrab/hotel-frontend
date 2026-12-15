import { CartLine } from '../../core/models/public.models';

const cents = (amount: string): number => Math.round(Number(amount) * 100);

/** Combined total of the cart in the currency's units, as a "1234.00" string. */
export function cartTotal(lines: readonly CartLine[]): string {
  return (lines.reduce((sum, l) => sum + cents(l.stay_total) * l.quantity, 0) / 100).toFixed(2);
}

/** One cart line's total (stay total × rooms), as a "1234.00" string. */
export function lineTotal(line: CartLine): string {
  return ((cents(line.stay_total) * line.quantity) / 100).toFixed(2);
}

export function cartRooms(lines: readonly CartLine[]): number {
  return lines.reduce((sum, l) => sum + l.quantity, 0);
}

export function cartCapacity(lines: readonly CartLine[]): number {
  return lines.reduce((sum, l) => sum + l.capacity * l.quantity, 0);
}

/** Nights between two Y-m-d dates (0 when either is missing or out of order). */
export function nightsBetween(checkin: string, checkout: string): number {
  if (!checkin || !checkout) {
    return 0;
  }
  const ms = Date.parse(`${checkout}T00:00:00Z`) - Date.parse(`${checkin}T00:00:00Z`);
  return Number.isFinite(ms) && ms > 0 ? Math.round(ms / 86_400_000) : 0;
}

/** Y-m-d + n days, in UTC (no time-zone drift). */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "Mon, 12 Jan 2027" for a Y-m-d date. */
export function longDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export const PAYMENT_LABEL: Record<string, string> = {
  cash: 'Cash at the hotel',
  gcash: 'GCash',
  card: 'Credit / debit card',
  bank_transfer: 'Bank transfer',
};

export const PAYMENT_HELP: Record<string, string> = {
  cash: 'Pay in cash at the front desk when you check in.',
  gcash: 'The hotel will send GCash payment details to your email to settle before arrival.',
  card: 'Pay by card at the front desk when you check in.',
  bank_transfer: 'The hotel will send its bank details to your email to settle before arrival.',
};
