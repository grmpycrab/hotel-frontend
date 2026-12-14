import { DialogRef } from '@angular/cdk/dialog';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Guest } from '../../core/models/api.models';
import { GuestsService } from '../../core/services/guests.service';
import { apiFieldErrors } from '../../core/utils/api-error';
import { Button, Control, Drawer, Field, formError,
  friendlyError, PreviewLock } from '../../shared/ui';

/** fields this form shows API errors next to (see formError) */
const FIELDS = ['name', 'email', 'phone', 'id_number'];

/** Blank guest form model shared by the guest list (create) and detail (edit) screens. */
export function emptyGuest() {
  return { name: '', email: '', phone: '', id_number: '' };
}

/** Register a walk-in guest in a drawer; closes with the new guest. */
@Component({
  selector: 'app-guest-form',
  imports: [FormsModule, Drawer, Field, Control, Button, PreviewLock],
  template: `
    <app-drawer #drawer [dirty]="isDirty()" title="Add guest">
      <form id="guest-form" novalidate (ngSubmit)="save()">
        <app-field label="Full name" [error]="errors()['name']">
          <input appControl name="name" required maxlength="150" autocomplete="off" [(ngModel)]="form.name" />
        </app-field>
        <app-field label="Email" [error]="errors()['email']">
          <input appControl type="email" name="email" required maxlength="150" autocomplete="off" [(ngModel)]="form.email" />
        </app-field>
        <app-field label="Phone" optional [error]="errors()['phone']">
          <input appControl type="tel" name="phone" maxlength="30" autocomplete="off" [(ngModel)]="form.phone" />
        </app-field>
        <app-field label="ID number" optional helper="Passport or government ID" [error]="errors()['id_number']">
          <input appControl name="id_number" maxlength="50" autocomplete="off" [(ngModel)]="form.id_number" />
        </app-field>
        @if (error(); as message) {
          <p class="error" role="alert">{{ message }}</p>
        }
      </form>
      <button drawer-footer appButton variant="ghost" type="button" (click)="drawer.close()">Cancel</button>
      <button drawer-footer appButton appPreviewLock type="submit" form="guest-form" [loading]="saving()">Save guest</button>
    </app-drawer>
  `,
})
export class GuestForm {
  protected readonly ref = inject<DialogRef<Guest>>(DialogRef);
  private readonly guests = inject(GuestsService);

  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly errors = signal<Record<string, string>>({});
  protected form = emptyGuest();
  /** snapshot of the form as opened, to tell when it has been edited */
  private readonly pristine = JSON.stringify(this.form);

  protected isDirty(): boolean {
    return JSON.stringify(this.form) !== this.pristine;
  }

  protected save(): void {
    this.saving.set(true);
    this.error.set(null);
    this.errors.set({});
    this.guests
      .create({
        name: this.form.name.trim(),
        email: this.form.email.trim(),
        phone: this.form.phone.trim() || null,
        id_number: this.form.id_number.trim() || null,
      })
      .subscribe({
        next: (guest) => this.ref.close(guest),
        error: (err: unknown) => {
          this.errors.set(apiFieldErrors(err));
          this.error.set(formError(err, this.errors(), FIELDS));
          this.saving.set(false);
        },
      });
  }
}
