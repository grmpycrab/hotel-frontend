import { Location } from '@angular/common';
import { DIALOG_DATA } from '@angular/cdk/dialog';
import { Component, computed, Directive, inject, Injectable, input, output } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';

import { Button, Dialogs, Drawer } from '../../shared/ui';
import { BookingDetail } from '../bookings/booking-detail/booking-detail';
import { GuestDetail } from '../guests/guest-detail/guest-detail';

export type DetailKind = 'booking' | 'guest';

interface DetailData {
  kind: DetailKind;
  id: number;
}

/** Full-page route of each detail screen; the drawer shows the same screen. */
const PAGE: Record<DetailKind, string> = { booking: '/bookings', guest: '/guests' };

/**
 * Booking or guest detail in a drawer over the current list. The screen is
 * the routed page component itself, so actions behave exactly as on its page.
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
  protected readonly page = PAGE[this.data.kind];
  protected readonly title = this.data.kind === 'booking' ? `Booking #${this.data.id}` : 'Guest';
}

/** Opens a booking or guest in the detail drawer; emits once when it closes. */
@Injectable({ providedIn: 'root' })
export class DetailDrawers {
  private readonly dialogs = inject(Dialogs);

  open(kind: DetailKind, id: number): Observable<unknown> {
    return this.dialogs.drawer(DetailDrawer, { kind, id }, { wide: true }).closed;
  }
}

/**
 * Link to a booking or guest that opens it in a drawer on a plain click.
 * It is a real link to the detail page, so Ctrl/Cmd/middle click and
 * "open in new tab" still go to the full page.
 *   <a appDetailLink="booking" [detailId]="b.id" (detailClosed)="load()">#{{ b.id }}</a>
 */
@Directive({
  selector: 'a[appDetailLink]',
  host: { '[attr.href]': 'href()', '(click)': 'open($event)' },
})
export class DetailLink {
  readonly appDetailLink = input.required<DetailKind>();
  readonly detailId = input.required<number>();
  /** drawer closed; the detail may have changed, so lists can reload */
  readonly detailClosed = output<void>();

  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly drawers = inject(DetailDrawers);

  protected readonly href = computed(() =>
    this.location.prepareExternalUrl(
      this.router.serializeUrl(this.router.createUrlTree([PAGE[this.appDetailLink()], this.detailId()])),
    ),
  );

  protected open(event: MouseEvent): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    this.drawers.open(this.appDetailLink(), this.detailId()).subscribe(() => this.detailClosed.emit());
  }
}
