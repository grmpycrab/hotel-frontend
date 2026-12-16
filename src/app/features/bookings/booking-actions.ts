import { inject, Injectable } from '@angular/core';
import { filter, Observable, switchMap, tap } from 'rxjs';

import { Booking, BookingStatus } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { BookingAction, BookingsService } from '../../core/services/bookings.service';
import { Dialogs, statusLabel, ToastService } from '../../shared/ui';
import { DetailDrawers } from '../details/detail-link';

export interface ActionButton {
  action: BookingAction;
  label: string;
  /** statuses the API allows this action from (BookingModel::TRANSITIONS) */
  from: BookingStatus[];
  staffOnly: boolean;
  /** destructive: asks first */
  confirm?: { title: string; message: string; label: string };
}

const ACTIONS: ActionButton[] = [
  { action: 'confirm', label: 'Confirm', from: ['pending'], staffOnly: true },
  { action: 'check-in', label: 'Check in', from: ['pending', 'confirmed'], staffOnly: true },
  { action: 'check-out', label: 'Check out', from: ['checked_in'], staffOnly: true },
  {
    action: 'no-show',
    label: 'Mark no-show',
    from: ['pending', 'confirmed'],
    staffOnly: true,
    confirm: { title: 'Mark as no-show?', message: 'The rooms are released and the booking closes.', label: 'Mark no-show' },
  },
  {
    action: 'cancel',
    label: 'Cancel booking',
    from: ['pending', 'confirmed'],
    staffOnly: false,
    confirm: { title: 'Cancel this booking?', message: 'The rooms are released. This cannot be undone.', label: 'Cancel booking' },
  },
];

/**
 * Status changes on a booking (confirm, check in, cancel, ...), shared by the
 * bookings list and the booking screen: which ones the signed-in role may
 * run, the confirm step for destructive ones, and the success toast.
 */
@Injectable({ providedIn: 'root' })
export class BookingActions {
  private readonly bookings = inject(BookingsService);
  private readonly dialogs = inject(Dialogs);
  private readonly toast = inject(ToastService);
  private readonly drawers = inject(DetailDrawers);
  private readonly auth = inject(AuthService);

  /** Actions for this booking's status and the signed-in role. */
  for(booking: Booking): ActionButton[] {
    const isStaff = this.auth.hasRole('front_desk', 'hotel_admin');
    const canCancel = this.auth.hasRole('guest', 'front_desk', 'hotel_admin');
    return ACTIONS.filter((a) => a.from.includes(booking.status) && (a.staffOnly ? isStaff : canCancel));
  }

  /**
   * The one next step shown on the row (check out a stay; check in from the
   * arrival day; confirm a pending booking), and the rest for the "⋯" menu.
   * A confirmed future stay has no next step yet. Destructive actions are
   * always in the menu.
   */
  split(booking: Pick<Booking, 'status' | 'check_in'>, today: string): { next: ActionButton | null; more: ActionButton[] } {
    const all = this.for(booking as Booking);
    const has = (a: BookingAction) => all.find((x) => x.action === a) ?? null;
    const next =
      has('check-out') ??
      (booking.check_in <= today ? has('check-in') : null) ??
      has('confirm');
    return { next, more: all.filter((a) => a !== next) };
  }

  find(booking: Booking, action: BookingAction): ActionButton | undefined {
    return this.for(booking).find((a) => a.action === action);
  }

  /** Confirms when needed, runs it and toasts; emits the updated booking (nothing if declined). Errors pass through. */
  run(booking: Booking, button: ActionButton): Observable<Booking> {
    // money still owed: check-out happens in the booking (collect, or leave it owed with a reason)
    if (button.action === 'check-out' && Number(booking.balance_due ?? 0) > 0) {
      return this.drawers.open('booking', booking.id).pipe(switchMap(() => this.bookings.get(booking.id)));
    }
    const asked = button.confirm
      ? this.dialogs.confirm({
          title: button.confirm.title,
          message: button.confirm.message,
          affects: [`Booking #${booking.id}${booking.guest_name ? ' · ' + booking.guest_name : ''}`, rooms(booking)].filter(Boolean),
          confirmLabel: button.confirm.label,
          cancelLabel: 'Keep booking',
        })
      : null;
    const act = () =>
      this.bookings.act(booking.id, button.action).pipe(
        tap((updated) => this.toast.success(`Booking #${updated.id} is now ${statusLabel(updated.status).toLowerCase()}.`)),
      );
    return asked ? asked.pipe(filter(Boolean), switchMap(act)) : act();
  }
}

function rooms(booking: Booking): string {
  const numbers = booking.rooms.map((r) => r.room_number);
  return numbers.length ? `Room${numbers.length > 1 ? 's' : ''} ${numbers.join(', ')}` : '';
}

