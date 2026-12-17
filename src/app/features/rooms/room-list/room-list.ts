import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { facts, plural } from '../../../core/utils/plural';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { combineLatest } from 'rxjs';

import { Room, RoomStatus, RoomType, Stay } from '../../../core/models/api.models';
import { AuthService } from '../../../core/services/auth.service';
import { BookingsService } from '../../../core/services/bookings.service';
import { RoomsService } from '../../../core/services/rooms.service';
import { TenantService } from '../../../core/services/tenant.service';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  Button,
  Dialogs,
  EmptyState,
  ErrorState,
  FilterChip,
  FilterChips,
  friendlyError,
  PageHeader,
  PreviewLock,
  StatusPill,
  statusLabel,
  Table,
  TableCell,
  TableColumn,
  TableRowActions,
  ToastService,
  TableCard,
} from '../../../shared/ui';
import { RoomBoard, RoomTile } from '../../dashboard/room-board';
import { openRoomDrawer } from '../../details/room-drawer';
import { RoomForm, RoomFormData } from './room-form';

type View = 'grid' | 'list' | 'maintenance';

/** Statuses that hold a room today. */
const HOLDS_ROOM = ['pending', 'confirmed', 'checked_in', 'checked_out'];

/**
 * Room inventory. Grid (the dashboard's room board), list, and a
 * maintenance view of rooms out of service. Front desk sees it; hotel_admin
 * also adds, edits and changes room status in one click (with Undo).
 */
@Component({
  selector: 'app-room-list',
  imports: [
    NgTemplateOutlet,
    TableCard,
    FormsModule,
    RouterLink,
    IconComponent,
    MoneyPipe,
    Button,
    EmptyState,
    ErrorState,
    FilterChips,
    PageHeader,
    PreviewLock,
    StatusPill,
    Table,
    TableCell,
    TableRowActions,
    RoomBoard,
  ],
  templateUrl: './room-list.html',
  styleUrl: './room-list.scss',
})
export class RoomList implements OnInit {
  /** the hotel's currency, passed to the pure money pipe */
  protected readonly currency = inject(TenantService).currency;
  private readonly roomsService = inject(RoomsService);
  private readonly bookingsService = inject(BookingsService);
  private readonly dialogs = inject(Dialogs);
  private readonly toast = inject(ToastService);

  protected readonly canEdit = inject(AuthService).hasRole('hotel_admin');
  private readonly tenant = inject(TenantService);
  protected readonly today = this.tenant.today();
  /** sizes the board's and the table's skeletons */
  protected readonly roomCount = computed(() => this.tenant.hotel()?.room_count);

  protected readonly rooms = signal<Room[]>([]);
  protected readonly roomTypes = signal<RoomType[]>([]);
  /** stays touching today, for the grid colors */
  protected readonly todays = signal<Stay[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<unknown>(null);
  /** room id with a status change in flight */
  protected readonly busyId = signal<number | null>(null);
  protected readonly highlight = signal<number[]>([]);

  protected readonly view = signal<View>('grid');
  protected readonly floor = signal<string>('');
  protected readonly typeId = signal<number | ''>('');

  protected readonly subtitle = computed(() => {
    if (this.loading()) return null;
    const out = this.rooms().filter((r) => r.status !== 'available').length;
    return facts(plural(this.rooms().length, 'room'), out ? `${out} out of service` : null);
  });
  protected readonly viewChips = computed<FilterChip[]>(() => [
    { value: 'grid', label: 'Grid' },
    { value: 'list', label: 'List' },
    { value: 'maintenance', label: 'Maintenance', count: this.loading() ? null : this.rooms().filter((r) => r.status !== 'available').length },
  ]);
  protected viewSelection = ['grid'];

  protected readonly floors = computed(() =>
    [...new Set(this.rooms().map((r) => r.floor).filter((f): f is string => !!f))].sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true }),
    ),
  );

  protected readonly shown = computed(() => {
    const floor = this.floor();
    const type = this.typeId();
    return this.rooms()
      .filter((r) => (!floor || r.floor === floor) && (!type || r.room_type_id === type))
      .filter((r) => this.view() !== 'maintenance' || r.status !== 'available');
  });

  protected readonly columns: TableColumn<Room>[] = [
    { key: 'room_number', label: 'Room', sortable: true },
    { key: 'floor', label: 'Floor', sortable: true },
    { key: 'room_type_name', label: 'Type', sortable: true },
    { key: 'capacity', label: 'Sleeps', align: 'end' },
    { key: 'base_rate', label: 'Base rate', align: 'end' },
    { key: 'status', label: 'Status' },
  ];

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    // combineLatest, not forkJoin: a cached copy shows at once, then the fresh one
    combineLatest({
      rooms: this.roomsService.rooms(),
      types: this.roomsService.roomTypes(),
      todays: this.bookingsService.calendar(this.today, this.today),
    }).subscribe({
      next: ({ rooms, types, todays }) => {
        this.rooms.set(sortRooms(rooms));
        this.roomTypes.set(types);
        this.todays.set(todays.filter((b) => HOLDS_ROOM.includes(b.status)));
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(err);
        this.loading.set(false);
      },
    });
  }

  protected setView(selection: string[]): void {
    this.viewSelection = selection.length ? selection : [this.view()];
    this.view.set((this.viewSelection[0] as View) ?? 'grid');
  }

  protected clearFilters(): void {
    this.floor.set('');
    this.typeId.set('');
  }

  protected openTile(tile: RoomTile): void {
    const state = tile.state === 'blocked' ? statusLabel(tile.room.status) : tile.state.replace(/^./, (c) => c.toUpperCase());
    openRoomDrawer(this.dialogs, { room: tile.room, booking: tile.booking, state }).subscribe();
  }

  protected openRoom(room: Room): void {
    const booking = this.todays().find((b) => b.rooms.some((r) => r.room_id === room.id) && b.status !== 'checked_out') ?? null;
    openRoomDrawer(this.dialogs, { room, booking, state: booking ? statusLabel(booking.status) : 'No stay today' }).subscribe();
  }

  protected openForm(room: Room | null): void {
    this.dialogs
      .drawer<Room, RoomFormData>(RoomForm, { room, roomTypes: this.roomTypes() })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.rooms.update((list) => sortRooms(room ? list.map((r) => (r.id === saved.id ? saved : r)) : [...list, saved]));
        this.flash(saved.id);
        this.toast.success(room ? `Room ${saved.room_number} saved.` : `Room ${saved.room_number} added.`);
      });
  }

  /** One-click status change, with Undo in the toast. */
  protected setStatus(room: Room, status: RoomStatus, undo = false): void {
    const previous = room.status;
    this.busyId.set(room.id);
    this.roomsService.updateRoom(room.id, { status }).subscribe({
      next: (saved) => {
        this.rooms.update((list) => list.map((r) => (r.id === saved.id ? saved : r)));
        this.busyId.set(null);
        this.flash(saved.id);
        const message = `Room ${saved.room_number} is now ${statusLabel(status).toLowerCase()}.`;
        if (undo) this.toast.info(message);
        else this.toast.success(message, { label: 'Undo', run: () => this.setStatus(saved, previous, true) });
      },
      error: (err: unknown) => {
        this.busyId.set(null);
        this.toast.error(friendlyError(err));
      },
    });
  }

  protected label(status: RoomStatus): string {
    return statusLabel(status);
  }

  private flash(id: number): void {
    this.highlight.set([id]);
    setTimeout(() => this.highlight.set([]), 1500);
  }
}

function sortRooms(rooms: Room[]): Room[] {
  return [...rooms].sort((a, b) => a.room_number.localeCompare(b.room_number, undefined, { numeric: true }));
}
