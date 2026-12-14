import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { RoomType } from '../../../core/models/api.models';
import { RoomsService, RoomTypeInput } from '../../../core/services/rooms.service';
import { apiFieldErrors } from '../../../core/utils/api-error';
import { Button, Control, Drawer, Field, formError,
  friendlyError, PreviewLock } from '../../../shared/ui';

/** fields this form shows API errors next to (see formError) */
const FIELDS = ['name', 'base_rate', 'capacity', 'amenities', 'description'];

/** Add or edit a room type in a drawer; closes with the saved type. */
@Component({
  selector: 'app-room-type-form',
  imports: [FormsModule, Drawer, Field, Control, Button, PreviewLock],
  template: `
    <app-drawer #drawer [dirty]="isDirty()" [title]="data ? 'Edit ' + data.name : 'Add room type'">
      <form id="type-form" novalidate (ngSubmit)="save()">
        <app-field label="Name" [error]="errors()['name']">
          <input appControl name="name" required maxlength="100" [(ngModel)]="form.name" />
        </app-field>
        <div class="pair">
          <app-field label="Base rate / night" [error]="errors()['base_rate']">
            <input appControl name="base_rate" inputmode="decimal" required placeholder="0.00" [(ngModel)]="form.base_rate" />
          </app-field>
          <app-field label="Sleeps" [error]="errors()['capacity']">
            <input appControl type="number" name="capacity" min="1" max="50" required [(ngModel)]="form.capacity" />
          </app-field>
        </div>
        <app-field label="Amenities" optional helper="Separate with commas, e.g. wifi, aircon, breakfast" [error]="errors()['amenities']">
          <input appControl name="amenities" [(ngModel)]="form.amenities" />
        </app-field>
        <app-field label="Description" optional [error]="errors()['description']">
          <textarea appControl name="description" rows="3" maxlength="5000" [(ngModel)]="form.description"></textarea>
        </app-field>
        @if (error(); as message) {
          <p class="error" role="alert">{{ message }}</p>
        }
      </form>
      <button drawer-footer appButton variant="ghost" type="button" (click)="drawer.close()">Cancel</button>
      <button drawer-footer appButton appPreviewLock type="submit" form="type-form" [loading]="saving()">Save room type</button>
    </app-drawer>
  `,
  styles: `
    .pair {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--space-3);
    }
  `,
})
export class RoomTypeForm {
  protected readonly data = inject<RoomType | null>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<RoomType>>(DialogRef);
  private readonly rooms = inject(RoomsService);

  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly errors = signal<Record<string, string>>({});

  protected form = {
    name: this.data?.name ?? '',
    description: this.data?.description ?? '',
    base_rate: this.data?.base_rate ?? '',
    capacity: this.data?.capacity ?? 2,
    amenities: (this.data?.amenities ?? []).join(', '),
  };

  /** snapshot of the form as opened, to tell when it has been edited */
  private readonly pristine = JSON.stringify(this.form);

  protected isDirty(): boolean {
    return JSON.stringify(this.form) !== this.pristine;
  }

  protected save(): void {
    const amenities = this.form.amenities.split(',').map((a) => a.trim()).filter(Boolean);
    const body: RoomTypeInput = {
      name: this.form.name.trim(),
      description: this.form.description.trim() || null,
      base_rate: String(this.form.base_rate).trim(),
      capacity: Number(this.form.capacity),
      amenities: amenities.length ? amenities : null,
    };
    this.saving.set(true);
    this.error.set(null);
    this.errors.set({});
    (this.data ? this.rooms.updateRoomType(this.data.id, body) : this.rooms.createRoomType(body)).subscribe({
      next: (saved) => this.ref.close(saved),
      error: (err: unknown) => {
        this.errors.set(apiFieldErrors(err));
        this.error.set(formError(err, this.errors(), FIELDS));
        this.saving.set(false);
      },
    });
  }
}
