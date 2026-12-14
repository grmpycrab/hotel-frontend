import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Room, RoomStatus, RoomType } from '../../../core/models/api.models';
import { RoomInput, RoomsService } from '../../../core/services/rooms.service';
import { apiFieldErrors } from '../../../core/utils/api-error';
import { Button, Control, Drawer, Field, formError,
  friendlyError, PreviewLock, statusLabel } from '../../../shared/ui';

/** fields this form shows API errors next to (see formError) */
const FIELDS = ['room_number', 'room_type_id', 'floor', 'status'];

export interface RoomFormData {
  /** null: add a room */
  room: Room | null;
  roomTypes: RoomType[];
}

/** Add or edit a room in a drawer; closes with the saved room. */
@Component({
  selector: 'app-room-form',
  imports: [FormsModule, Drawer, Field, Control, Button, PreviewLock],
  template: `
    <app-drawer #drawer [dirty]="isDirty()" [title]="data.room ? 'Edit room ' + data.room.room_number : 'Add room'">
      <form id="room-form" novalidate (ngSubmit)="save()">
        <app-field label="Room number" [error]="errors()['room_number']">
          <input appControl name="room_number" required maxlength="20" [(ngModel)]="form.room_number" />
        </app-field>
        <app-field label="Type" [error]="errors()['room_type_id']">
          <select appControl name="room_type_id" required [(ngModel)]="form.room_type_id">
            <option [ngValue]="null" disabled>Choose…</option>
            @for (t of data.roomTypes; track t.id) {
              <option [ngValue]="t.id">{{ t.name }}</option>
            }
          </select>
        </app-field>
        <app-field label="Floor" optional [error]="errors()['floor']">
          <input appControl name="floor" maxlength="10" [(ngModel)]="form.floor" />
        </app-field>
        <app-field label="Status" [error]="errors()['status']">
          <select appControl name="status" [(ngModel)]="form.status">
            @for (s of statuses; track s) {
              <option [value]="s">{{ label(s) }}</option>
            }
          </select>
        </app-field>
        @if (error(); as message) {
          <p class="error" role="alert">{{ message }}</p>
        }
      </form>
      <button drawer-footer appButton variant="ghost" type="button" (click)="drawer.close()">Cancel</button>
      <button drawer-footer appButton appPreviewLock type="submit" form="room-form" [loading]="saving()">Save room</button>
    </app-drawer>
  `,
})
export class RoomForm {
  protected readonly data = inject<RoomFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Room>>(DialogRef);
  private readonly rooms = inject(RoomsService);

  protected readonly statuses: RoomStatus[] = ['available', 'maintenance', 'out_of_service'];
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly errors = signal<Record<string, string>>({});

  protected form = {
    room_type_id: this.data.room?.room_type_id ?? (null as number | null),
    room_number: this.data.room?.room_number ?? '',
    floor: this.data.room?.floor ?? '',
    status: this.data.room?.status ?? ('available' as RoomStatus),
  };

  /** snapshot of the form as opened, to tell when it has been edited */
  private readonly pristine = JSON.stringify(this.form);

  protected isDirty(): boolean {
    return JSON.stringify(this.form) !== this.pristine;
  }

  protected label(s: RoomStatus): string {
    return statusLabel(s);
  }

  protected save(): void {
    const missing: Record<string, string> = {};
    if (!this.form.room_number.trim()) missing['room_number'] = 'Enter a room number.';
    if (!this.form.room_type_id) missing['room_type_id'] = 'Choose a room type.';
    if (Object.keys(missing).length) {
      this.errors.set(missing);
      this.error.set(null);
      return;
    }
    const body: RoomInput = {
      room_type_id: Number(this.form.room_type_id),
      room_number: this.form.room_number.trim(),
      floor: this.form.floor.trim() || null,
      status: this.form.status,
    };
    this.saving.set(true);
    this.error.set(null);
    this.errors.set({});
    const id = this.data.room?.id;
    (id ? this.rooms.updateRoom(id, body) : this.rooms.createRoom(body)).subscribe({
      next: (saved) => this.ref.close(saved),
      error: (err: unknown) => {
        this.errors.set(apiFieldErrors(err));
        this.error.set(formError(err, this.errors(), FIELDS));
        this.saving.set(false);
      },
    });
  }
}
