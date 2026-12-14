import { Location } from '@angular/common';
import { computed, Directive, inject, Injectable, input, output } from '@angular/core';
import { Router } from '@angular/router';
import { from, Observable, switchMap } from 'rxjs';

import { Dialogs } from '../../shared/ui';

export type DetailKind = 'booking' | 'guest';

export interface DetailData {
  kind: DetailKind;
  id: number;
}

/** Full-page route of each detail screen; the drawer shows the same screen. */
export const DETAIL_PAGE: Record<DetailKind, string> = { booking: '/bookings', guest: '/guests' };

/**
 * Opens a booking or guest in the detail drawer; emits once when it closes.
 * The drawer is imported lazily: it contains the detail screens, which use
 * DetailLink from this file (a static import would be circular, NG0919).
 */
@Injectable({ providedIn: 'root' })
export class DetailDrawers {
  private readonly dialogs = inject(Dialogs);

  open(kind: DetailKind, id: number): Observable<unknown> {
    return from(import('./detail-drawer')).pipe(
      switchMap(({ DetailDrawer }) => this.dialogs.drawer(DetailDrawer, { kind, id } satisfies DetailData, { wide: true }).closed),
    );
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
      this.router.serializeUrl(this.router.createUrlTree([DETAIL_PAGE[this.appDetailLink()], this.detailId()])),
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
