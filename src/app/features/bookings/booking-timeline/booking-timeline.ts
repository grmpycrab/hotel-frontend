import { DatePipe } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';

import { Room, Stay } from '../../../core/models/api.models';
import { addDaysIso, daysBetween } from '../../../core/utils/dates';
import { IconComponent, IconName } from '../../../shared/components/icon/icon.component';
import { statusLabel } from '../../../shared/ui';

interface Bar {
  booking: Stay;
  /** 1-based grid columns inside the day area */
  start: number;
  span: number;
  /** stay continues before / after the visible window */
  clippedStart: boolean;
  clippedEnd: boolean;
  label: string;
}

interface Lane {
  id: number;
  number: string;
  type: string;
  bars: Bar[];
}

/** Statuses that hold a room; cancelled and no-show stays are not drawn. */
const HOLDS_ROOM = ['pending', 'confirmed', 'checked_in', 'checked_out'];

/** lanes the skeleton shows: the last timeline's room count this session, or a guess */
let lastLaneCount = 8;

/** Each drawn status also gets an icon, so bars never rely on colour alone. */
const STATUS_ICON: Record<string, IconName> = {
  pending: 'clock',
  confirmed: 'check',
  checked_in: 'bed',
  checked_out: 'arrowOut',
};

/**
 * Rooms down the side, days across the top, a bar per stay colored by
 * booking status. Bars run from the check-in day up to (not including)
 * the check-out day, like the nights booked.
 * `loading` keeps the real day header and draws empty lanes (as many as the
 * last timeline had), so the swap to the real rooms changes no size.
 */
@Component({
  selector: 'app-booking-timeline',
  imports: [DatePipe, IconComponent],
  templateUrl: './booking-timeline.html',
  styleUrl: './booking-timeline.scss',
})
export class BookingTimeline {
  readonly rooms = input.required<Room[]>();
  readonly bookings = input.required<Stay[]>();
  /** first day shown, 'YYYY-MM-DD' */
  readonly start = input.required<string>();
  readonly days = input(14);
  /** highlighted column, usually the hotel's today */
  readonly today = input<string | null>(null);
  readonly caption = input('Bookings by room');
  readonly loading = input(false);
  /** lanes while loading (the hotel's room count, when known) */
  readonly skeletonLanes = input<number | null | undefined>(null);

  readonly open = output<Stay>();

  protected readonly icon = STATUS_ICON;
  protected readonly legend = HOLDS_ROOM.map((status) => ({ status, label: statusLabel(status), icon: STATUS_ICON[status] }));

  protected readonly dates = computed(() => Array.from({ length: this.days() }, (_, i) => addDaysIso(this.start(), i)));

  protected readonly lanes = computed<Lane[]>(() => {
    if (this.loading()) {
      return Array.from({ length: this.skeletonLanes() || lastLaneCount }, (_, i) => ({ id: -1 - i, number: '', type: '', bars: [] }));
    }
    if (this.rooms().length) lastLaneCount = this.rooms().length;
    const days = this.days();
    const start = this.start();
    const lanes = new Map<number, Lane>(
      this.rooms().map((r) => [r.id, { id: r.id, number: r.room_number, type: r.room_type_name, bars: [] }]),
    );
    for (const booking of this.bookings()) {
      if (!HOLDS_ROOM.includes(booking.status)) continue;
      const from = daysBetween(start, booking.check_in);
      const to = daysBetween(start, booking.check_out); // exclusive
      if (to <= 0 || from >= days) continue;
      const first = Math.max(from, 0);
      const last = Math.min(to, days);
      for (const room of booking.rooms) {
        lanes.get(room.room_id)?.bars.push({
          booking,
          start: first + 1,
          span: last - first,
          clippedStart: from < 0,
          clippedEnd: to > days,
          label: `Booking #${booking.id}${booking.guest_name ? ', ' + booking.guest_name : ''}, room ${room.room_number}, ${booking.check_in} to ${booking.check_out}, ${statusLabel(booking.status)}`,
        });
      }
    }
    return [...lanes.values()];
  });

  protected isWeekend(iso: string): boolean {
    const day = new Date(`${iso}T00:00:00Z`).getUTCDay();
    return day === 0 || day === 6;
  }
}
