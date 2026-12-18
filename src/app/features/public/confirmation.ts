import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { PublicBooking } from '../../core/models/public.models';
import { PublicSiteService } from '../../core/services/public-site.service';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { PricePipe } from '../../shared/pipes/price.pipe';
import { Button } from '../../shared/ui';
import { hotelTime, longDate, PAYMENT_HELP, PAYMENT_LABEL } from './cart';
import { PublicHotelStore } from './public-hotel.store';
import { noIndexWhileShown } from './public-layout';
import { BRAND } from '../../core/config/brand';

const STORE_KEY = 'hotel-public-bookings';

/** Keep a just-made booking for its confirmation page (this browser tab only, survives reload). */
export function rememberBooking(booking: PublicBooking): void {
  try {
    const all = JSON.parse(sessionStorage.getItem(STORE_KEY) ?? '{}') as Record<string, PublicBooking>;
    all[booking.reference] = booking;
    sessionStorage.setItem(STORE_KEY, JSON.stringify(all));
  } catch {
    /* storage unavailable: the page shows the "see your bookings" fallback */
  }
}

function recalledBooking(reference: string): PublicBooking | null {
  try {
    const all = JSON.parse(sessionStorage.getItem(STORE_KEY) ?? '{}') as Record<string, PublicBooking>;
    return all[reference] ?? null;
  } catch {
    return null;
  }
}

/** iCalendar text for an all-day stay event (check-in day to check-out day). */
export function stayIcs(b: PublicBooking, hotelName: string, address: string): string {
  const day = (d: string) => d.replaceAll('-', '');
  const esc = (t: string) => t.replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${BRAND.product}//Public booking//EN`,
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${b.reference}@hoteldesk`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${day(b.check_in)}`,
    `DTEND;VALUE=DATE:${day(b.check_out)}`,
    `SUMMARY:${esc(`Stay at ${hotelName}`)}`,
    `DESCRIPTION:${esc(`Booking ${b.reference}. Check-in from ${hotelTime(b.hotel.check_in_time, b.hotel.time_format)}, check-out until ${hotelTime(b.hotel.check_out_time, b.hotel.time_format)}.`)}`,
    ...(address ? [`LOCATION:${esc(address)}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

/** Booking confirmation: reference, dates, rooms, total, how to pay, contact, add to calendar. */
@Component({
  selector: 'app-confirmation',
  imports: [RouterLink, IconComponent, PricePipe, Button],
  templateUrl: './confirmation.html',
  styleUrl: './confirmation.scss',
})
export class Confirmation {
  private readonly _noIndex = noIndexWhileShown();
  protected readonly store = inject(PublicHotelStore);
  private readonly site = inject(PublicSiteService);

  readonly reference = input.required<string>();

  protected readonly hotel = this.store.hotelData;
  protected readonly booking = computed(() => recalledBooking(this.reference()));
  protected readonly longDate = longDate;
  protected readonly hotelTime = hotelTime;
  protected readonly paymentLabel = (m: string | null) => (m ? (PAYMENT_LABEL[m] ?? m) : '');
  protected readonly paymentHelp = (m: string | null) => (m ? (PAYMENT_HELP[m] ?? '') : '');
  protected readonly home = computed(() => this.site.path(this.store.slug()));

  protected readonly address = computed(() => {
    const loc = this.hotel()?.location;
    return loc ? [loc.address, loc.city, loc.province, loc.country].filter(Boolean).join(', ') : '';
  });

  protected addToCalendar(): void {
    const b = this.booking();
    const h = this.hotel();
    if (!b || !h) return;
    const blob = new Blob([stayIcs(b, h.name, this.address())], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${b.reference}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
