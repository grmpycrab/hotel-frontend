import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Booking, Room } from '../../core/models/api.models';

export type RoomState = 'occupied' | 'departing' | 'arriving' | 'available' | 'blocked';

export interface RoomTile {
  room: Room;
  state: RoomState;
  booking: Booking | null;
  /** tooltip / accessible description */
  label: string;
}

const LEGEND: { state: RoomState; label: string }[] = [
  { state: 'occupied', label: 'Occupied' },
  { state: 'departing', label: 'Departing' },
  { state: 'arriving', label: 'Arriving' },
  { state: 'available', label: 'Available' },
  { state: 'blocked', label: 'Maintenance' },
];

/**
 * Whole property at a glance: one tile per room, coloured by what is
 * happening in it today. Built from the rooms list and today's bookings.
 * A tile links to its booking, or to the rooms screen when it is free.
 */
@Component({
  selector: 'app-room-board',
  imports: [RouterLink],
  template: `
    <ul class="legend" aria-label="Legend">
      @for (l of legend; track l.state) {
        <li><span class="swatch" [attr.data-state]="l.state"></span>{{ l.label }} <b>{{ counts()[l.state] }}</b></li>
      }
    </ul>
    <ul class="board">
      @for (t of tiles(); track t.room.id; let i = $index) {
        <li [style.--i]="i">
          <a
            class="tile"
            [attr.data-state]="t.state"
            [routerLink]="t.booking ? ['/bookings', t.booking.id] : '/rooms'"
            [title]="t.label"
            [attr.aria-label]="t.label"
          >{{ t.room.room_number }}</a>
        </li>
      } @empty {
        <li class="none">No rooms yet. Add them on the Rooms screen.</li>
      }
    </ul>
  `,
  styleUrl: './room-board.scss',
})
export class RoomBoard {
  readonly rooms = input.required<Room[]>();
  /** active bookings whose stay touches today */
  readonly bookings = input.required<Booking[]>();
  readonly today = input.required<string>();

  protected readonly legend = LEGEND;

  protected readonly tiles = computed<RoomTile[]>(() => {
    const today = this.today();
    const byRoom = new Map<number, Booking[]>();
    for (const b of this.bookings()) {
      for (const r of b.rooms) byRoom.set(r.room_id, [...(byRoom.get(r.room_id) ?? []), b]);
    }

    return [...this.rooms()]
      .sort((a, b) => a.room_number.localeCompare(b.room_number, undefined, { numeric: true }))
      .map((room) => {
        const list = byRoom.get(room.id) ?? [];
        const inHouse = list.find((b) => b.status === 'checked_in');
        const arriving = list.find((b) => b.check_in === today && (b.status === 'pending' || b.status === 'confirmed'));
        const blocked = room.status !== 'available';

        let state: RoomState = 'available';
        let booking: Booking | null = null;
        if (inHouse) {
          state = inHouse.check_out === today ? 'departing' : 'occupied';
          booking = inHouse;
        } else if (arriving) {
          state = 'arriving';
          booking = arriving;
        } else if (blocked) {
          state = 'blocked';
        }

        const who = booking?.guest_name ? ` · ${booking.guest_name}` : '';
        const what = blocked && !booking ? room.status.replace(/_/g, ' ') : LEGEND.find((l) => l.state === state)!.label.toLowerCase();
        return { room, state, booking, label: `Room ${room.room_number} (${room.room_type_name}): ${what}${who}` };
      });
  });

  protected readonly counts = computed(() => {
    const counts: Record<RoomState, number> = { occupied: 0, departing: 0, arriving: 0, available: 0, blocked: 0 };
    for (const t of this.tiles()) counts[t.state]++;
    return counts;
  });
}
