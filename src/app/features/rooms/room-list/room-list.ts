import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { Room, RoomStatus, RoomType } from '../../../core/models/api.models';
import { AuthService } from '../../../core/services/auth.service';
import { RoomInput, RoomsService } from '../../../core/services/rooms.service';
import { apiErrorMessage, apiFieldErrors } from '../../../core/utils/api-error';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { PageHeader, PreviewLock } from '../../../shared/ui';

interface RoomForm {
  room_type_id: number | null;
  room_number: string;
  floor: string;
  status: RoomStatus;
}

/** Room inventory: front desk sees it, hotel_admin also adds and edits rooms. */
@Component({
  selector: 'app-room-list',
  imports: [MoneyPipe, FormsModule, RouterLink, IconComponent, PageHeader, PreviewLock],
  templateUrl: './room-list.html',
})
export class RoomList implements OnInit {
  private readonly roomsService = inject(RoomsService);

  protected readonly canEdit = inject(AuthService).hasRole('hotel_admin');
  protected readonly statuses: RoomStatus[] = ['available', 'maintenance', 'out_of_service'];

  protected readonly rooms = signal<Room[]>([]);
  protected readonly roomTypes = signal<RoomType[]>([]);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly fieldErrors = signal<Record<string, string>>({});

  protected filter: { status: RoomStatus | ''; room_type_id: number | '' } = { status: '', room_type_id: '' };

  /** null = form closed, 0 = new room, otherwise the room being edited */
  protected readonly editingId = signal<number | null>(null);
  protected form: RoomForm = emptyForm();

  ngOnInit(): void {
    this.roomsService.roomTypes().subscribe({ next: (t) => this.roomTypes.set(t), error: () => undefined });
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.roomsService
      .rooms({ status: this.filter.status || undefined, room_type_id: this.filter.room_type_id || undefined })
      .subscribe({
        next: (rooms) => {
          this.rooms.set(rooms);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.error.set(apiErrorMessage(err, 'Could not load rooms.'));
          this.loading.set(false);
        },
      });
  }

  protected startCreate(): void {
    this.form = emptyForm();
    this.fieldErrors.set({});
    this.editingId.set(0);
  }

  protected startEdit(room: Room): void {
    this.form = { room_type_id: room.room_type_id, room_number: room.room_number, floor: room.floor ?? '', status: room.status };
    this.fieldErrors.set({});
    this.editingId.set(room.id);
  }

  protected close(): void {
    this.editingId.set(null);
  }

  protected save(): void {
    const id = this.editingId();
    if (id === null) return;

    const body: RoomInput = {
      room_type_id: Number(this.form.room_type_id),
      room_number: this.form.room_number.trim(),
      floor: this.form.floor.trim() || null,
      status: this.form.status,
    };

    this.saving.set(true);
    this.error.set(null);
    this.fieldErrors.set({});

    const request = id === 0 ? this.roomsService.createRoom(body) : this.roomsService.updateRoom(id, body);
    request.subscribe({
      next: (saved) => {
        this.rooms.update((list) =>
          id === 0
            ? [...list, saved].sort((a, b) => a.room_number.localeCompare(b.room_number, undefined, { numeric: true }))
            : list.map((r) => (r.id === saved.id ? saved : r)),
        );
        this.saving.set(false);
        this.close();
      },
      error: (err: unknown) => {
        this.error.set(apiErrorMessage(err, 'Could not save the room.'));
        this.fieldErrors.set(apiFieldErrors(err));
        this.saving.set(false);
      },
    });
  }
}

function emptyForm(): RoomForm {
  return { room_type_id: null, room_number: '', floor: '', status: 'available' };
}
