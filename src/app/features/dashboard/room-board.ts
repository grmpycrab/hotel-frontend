import { Component, computed, effect, input, output } from '@angular/core';

import { Room, Stay } from '../../core/models/api.models';
import { IconComponent, IconName } from '../../shared/components/icon/icon.component';

export type RoomState = 'occupied' | 'departing' | 'arriving' | 'available' | 'blocked';

export interface RoomTile {
  room: Room;
  state: RoomState;
  booking: Stay | null;
  /** tooltip / accessible description */
  label: string;
}

/** Each state also has its own icon, so the board never relies on colour alone. */
const LEGEND: { state: RoomState; label: string; icon: IconName }[] = [
  { state: 'occupied', label: 'Occupied', icon: 'bed' },
  { state: 'departing', label: 'Departing', icon: 'arrowOut' },
  { state: 'arriving', label: 'Arriving', icon: 'arrowIn' },
  { state: 'available', label: 'Available', icon: 'check' },
  { state: 'blocked', label: 'Maintenance', icon: 'ban' },
];
const ICON = Object.fromEntries(LEGEND.map((l) => [l.state, l.icon])) as Record<RoomState, IconName>;

/** tiles the skeleton shows without `skeletonCount`: the last board's size this session, or a guess */
let lastRoomCount = 12;

/**
 * Whole property at a glance: one tile per room, coloured by what is
 * happening in it today. Built from the rooms list and today's bookings.
 * Clicking a tile emits it (the page opens the room drawer).
 * `loading` shows the board's own skeleton: the real legend with its counts
 * blank, and empty tiles of the real size (as many as the last board had).
 * `animate` pops the tiles in once (the page's first load only).
 */
@Component({
  selector: 'app-room-board',
  imports: [IconComponent],
  template: `
    <ul class="legend" aria-label="Legend">
      @for (l of legend; track l.state) {
        <li>
          <span class="swatch" [attr.data-state]="l.state"><app-icon [name]="l.icon" /></span>{{ l.label }}
          <b class="count" [class.t-zero]="!loading() && !counts()[l.state]">{{ loading() ? '' : counts()[l.state] }}</b>
        </li>
      }
    </ul>
    @if (loading()) {
      <ul class="board" aria-busy="true" aria-label="Loading rooms">
        @for (i of skeleton(); track i) {
          <li><span class="tile app-bone"></span></li>
        }
      </ul>
    } @else {
    <ul class="board" [class.enter]="animate()" [class.app-fade-in]="!animate()">
      @for (t of tiles(); track t.room.id; let i = $index) {
        <li [style.--i]="i">
          <button
            type="button"
            class="tile"
            [attr.data-state]="t.state"
            [title]="t.label"
            [attr.aria-label]="t.label"
            (click)="open.emit(t)"
          >
            {{ t.room.room_number }}
            <app-icon class="state-icon" [name]="icon[t.state]" />
          </button>
        </li>
      } @empty {
        <li class="none">No rooms yet. Add them on the Rooms screen.</li>
      }
    </ul>
    }
  `,
  styleUrl: './room-board.scss',
})
export class RoomBoard {
  readonly rooms = input.required<Room[]>();
  /** active bookings whose stay touches today */
  readonly bookings = input.required<Stay[]>();
  readonly today = input.required<string>();
  readonly loading = input(false);
  readonly animate = input(false);
  /** tiles while loading (the hotel's room count, when known) */
  readonly skeletonCount = input<number | null | undefined>(null);

  readonly open = output<RoomTile>();

  protected readonly legend = LEGEND;
  protected readonly icon = ICON;
  protected readonly skeleton = computed(() => Array.from({ length: this.skeletonCount() || lastRoomCount }, (_, i) => i));

  protected readonly tiles = computed<RoomTile[]>(() => {
    const today = this.today();
    const byRoom = new Map<number, Stay[]>();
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
        let booking: Stay | null = null;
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

  private readonly remember = effect(() => {
    if (!this.loading() && this.rooms().length) lastRoomCount = this.rooms().length;
  });

  protected readonly counts = computed(() => {
    const counts: Record<RoomState, number> = { occupied: 0, departing: 0, arriving: 0, available: 0, blocked: 0 };
    for (const t of this.tiles()) counts[t.state]++;
    return counts;
  });
}
