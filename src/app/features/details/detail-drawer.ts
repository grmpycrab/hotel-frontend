import { DIALOG_DATA } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Button, Drawer } from '../../shared/ui';
import { BookingDetail } from '../bookings/booking-detail/booking-detail';
import { GuestDetail } from '../guests/guest-detail/guest-detail';

import { DetailData, DETAIL_PAGE } from './detail-link';

/**
 * Booking or guest detail in a drawer over the current list. The screen is
 * the routed page component itself, so actions behave exactly as on its page.
 * Loaded lazily by DetailDrawers (detail-link.ts): the detail screens use
 * DetailLink themselves, so a static import there would be circular.
 */
@Component({
  selector: 'app-detail-drawer',
  imports: [Drawer, Button, RouterLink, BookingDetail, GuestDetail],
  template: `
    <app-drawer [title]="title">
      @switch (data.kind) {
        @case ('booking') { <app-booking-detail [id]="id" embedded /> }
        @case ('guest') { <app-guest-detail [id]="id" embedded /> }
      }
      <a drawer-footer appButton variant="secondary" [routerLink]="[page, data.id]">Open full page</a>
    </app-drawer>
  `,
})
export class DetailDrawer {
  protected readonly data = inject<DetailData>(DIALOG_DATA);
  protected readonly id = String(this.data.id);
  protected readonly page = DETAIL_PAGE[this.data.kind];
  protected readonly title = this.data.kind === 'booking' ? `Booking #${this.data.id}` : 'Guest';
}
