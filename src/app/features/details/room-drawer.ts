import { DatePipe } from '@angular/common';
import { DIALOG_DATA } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { RouterLink } from '@angular/router';

import { Room, Stay } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { Button, Dialogs, Drawer, StatusPill } from '../../shared/ui';
import { DetailLink } from './detail-link';
import { TenantService } from '../../core/services/tenant.service';

export interface RoomDrawerData {
  room: Room;
  /** stay in the room today (in house or arriving), if any */
  booking: Stay | null;
  /** what the room board shows, e.g. "Occupied" */
  state: string;
}

/** A room at a glance, opened from a room board tile with openRoomDrawer(). */
@Component({
  selector: 'app-room-drawer',
  imports: [Drawer, Button, StatusPill, DetailLink, RouterLink, DatePipe, MoneyPipe],
  template: `
    <app-drawer [title]="'Room ' + data.room.room_number">
      <p class="state">
        <app-status-pill [status]="data.room.status" />
        <span class="muted">Today: {{ data.state }}</span>
      </p>
      <dl class="summary">
        <div><dt>Type</dt><dd>{{ data.room.room_type_name }}</dd></div>
        <div><dt>Floor</dt><dd>{{ data.room.floor || '—' }}</dd></div>
        <div><dt>Sleeps</dt><dd>{{ data.room.capacity }}</dd></div>
        <div><dt>Base rate</dt><dd>{{ data.room.base_rate | money: currency() }} / night</dd></div>
      </dl>

      <h3 class="section-title">Today's stay</h3>
      @if (data.booking; as b) {
        <a class="stay" appDetailLink="booking" [detailId]="b.id">
          <strong>{{ b.guest_name ?? 'Booking #' + b.id }}</strong>
          <span class="muted">#{{ b.id }} · {{ b.check_in | date: 'MMM d' }} – {{ b.check_out | date: 'MMM d' }}</span>
          <app-status-pill [status]="b.status" />
        </a>
      } @else {
        <p class="muted">No one is staying or arriving today.</p>
      }

      @if (canBook) {
        <a drawer-footer appButton variant="secondary" routerLink="/bookings/new">New booking</a>
      }
      @if (canEdit) {
        <a drawer-footer appButton variant="secondary" routerLink="/rooms">Manage rooms</a>
      }
    </app-drawer>
  `,
  styles: `
    .state {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      margin: 0 0 var(--space-4);
    }
    .section-title {
      margin: var(--space-5) 0 var(--space-2);
      font-size: var(--text-md);
      font-weight: var(--weight-strong);
    }
    .stay {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: var(--space-1) var(--space-3);
      align-items: center;
      padding: var(--space-3) var(--space-4);
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      color: inherit;
      text-decoration: none;

      &:hover {
        border-color: var(--border-strong);
        box-shadow: var(--shadow-card);
      }
      .muted {
        grid-column: 1;
        font-size: var(--text-sm);
      }
      app-status-pill {
        grid-row: 1 / span 2;
        grid-column: 2;
      }
    }
  `,
})
export class RoomDrawer {
  /** the hotel's currency, passed to the pure money pipe */
  protected readonly currency = inject(TenantService).currency;
  protected readonly data = inject<RoomDrawerData>(DIALOG_DATA);
  private readonly auth = inject(AuthService);
  protected readonly canBook = this.auth.hasRole('front_desk', 'hotel_admin');
  protected readonly canEdit = this.auth.hasRole('hotel_admin');
}

/** Opens the room drawer; emits once when it closes. */
export function openRoomDrawer(dialogs: Dialogs, data: RoomDrawerData): Observable<unknown> {
  return dialogs.drawer(RoomDrawer, data).closed;
}
