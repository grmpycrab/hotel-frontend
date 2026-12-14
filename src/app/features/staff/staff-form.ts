import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { StaffMember, StaffRole } from '../../core/models/api.models';
import { StaffChanges, StaffService } from '../../core/services/staff.service';
import { apiFieldErrors } from '../../core/utils/api-error';
import { Button, Control, Drawer, Field, formError,
  friendlyError, PreviewLock } from '../../shared/ui';

/** fields this form shows API errors next to (see formError) */
const FIELDS = ['name', 'email', 'phone', 'role', 'status', 'password', 'id'];

export interface StaffFormData {
  /** null: new account */
  member: StaffMember | null;
  /** super_admin route only */
  hotelId?: number;
  /** signed-in user's id */
  myId: number | null;
}

export const ROLE_LABEL: Record<StaffRole, string> = {
  hotel_admin: 'Hotel admin',
  front_desk: 'Front desk',
  accounting: 'Accounting',
};

/** Add or edit a staff account in a drawer; closes with the saved account (and whether the password changed). */
@Component({
  selector: 'app-staff-form',
  imports: [FormsModule, Drawer, Field, Control, Button, PreviewLock],
  template: `
    <app-drawer #drawer [dirty]="isDirty()" [title]="m ? 'Edit ' + m.name : 'Add staff member'">
      <form id="staff-form" novalidate (ngSubmit)="save()">
        @if (m) {
          <p class="muted">Login ID: <code>{{ m.username }}</code></p>
        }
        <app-field label="Full name" [error]="errors()['name']">
          <input appControl name="name" required maxlength="150" [(ngModel)]="form.name" />
        </app-field>
        <app-field label="Email" optional [error]="errors()['email']">
          <input appControl type="email" name="email" maxlength="150" [(ngModel)]="form.email" />
        </app-field>
        <app-field label="Phone" optional [error]="errors()['phone']">
          <input appControl type="tel" name="phone" maxlength="30" [(ngModel)]="form.phone" />
        </app-field>
        <app-field label="Role" [error]="errors()['role']">
          <select appControl name="role" [(ngModel)]="form.role">
            @for (r of roles; track r) {
              <option [value]="r">{{ roleLabel[r] }}</option>
            }
          </select>
        </app-field>
        @if (m) {
          <app-field label="Status" [error]="errors()['status']">
            <select appControl name="status" [(ngModel)]="form.status">
              <option value="active">Active</option>
              <option value="inactive">Inactive (can't sign in)</option>
            </select>
          </app-field>
        }
        <app-field
          [label]="m ? 'Reset password' : 'Temporary password'"
          [optional]="!!m"
          helper="At least 8 characters. They must change it on their next sign-in."
          [error]="errors()['password']"
        >
          <input appControl type="password" name="password" autocomplete="new-password" minlength="8" maxlength="72" [required]="!m" [(ngModel)]="form.password" />
        </app-field>
        @if (!m) {
          <p class="muted hint">
            A login ID such as <strong>{{ form.role === 'hotel_admin' ? 'HA' : form.role === 'front_desk' ? 'FD' : 'AS' }}-001</strong>
            (with the hotel code in front) is generated on save. It stays the same if the role changes later.
          </p>
        }
        @if (errors()['id']; as e) {
          <p class="error" role="alert">{{ e }}</p>
        }
        @if (error(); as message) {
          <p class="error" role="alert">{{ message }}</p>
        }
      </form>
      <button drawer-footer appButton variant="ghost" type="button" (click)="drawer.close()">Cancel</button>
      <button drawer-footer appButton appPreviewLock type="submit" form="staff-form" [loading]="saving()">{{ m ? 'Save changes' : 'Create account' }}</button>
    </app-drawer>
  `,
  styles: `
    .hint {
      font-size: var(--text-sm);
    }
  `,
})
export class StaffForm {
  private readonly data = inject<StaffFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<{ member: StaffMember; passwordSet: boolean }>>(DialogRef);
  private readonly staff = inject(StaffService);

  protected readonly m = this.data.member;
  protected readonly roles: StaffRole[] = ['hotel_admin', 'front_desk', 'accounting'];
  protected readonly roleLabel = ROLE_LABEL;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly errors = signal<Record<string, string>>({});

  protected form = {
    name: this.m?.name ?? '',
    email: this.m?.email ?? '',
    phone: this.m?.phone ?? '',
    role: this.m?.role ?? ('front_desk' as StaffRole),
    status: this.m?.status ?? ('active' as 'active' | 'inactive'),
    password: '',
  };

  /** snapshot of the form as opened, to tell when it has been edited */
  private readonly pristine = JSON.stringify(this.form);

  protected isDirty(): boolean {
    return JSON.stringify(this.form) !== this.pristine;
  }

  protected save(): void {
    this.saving.set(true);
    this.error.set(null);
    this.errors.set({});
    const request = this.m
      ? this.staff.update(this.m.id, this.changes(), this.data.hotelId)
      : this.staff.create(
          {
            name: this.form.name.trim(),
            email: this.form.email.trim() || undefined,
            password: this.form.password,
            role: this.form.role,
            phone: this.form.phone.trim() || undefined,
          },
          this.data.hotelId,
        );
    request.subscribe({
      next: (member) => this.ref.close({ member, passwordSet: !!this.form.password }),
      error: (err: unknown) => {
        this.errors.set(apiFieldErrors(err));
        this.error.set(formError(err, this.errors(), FIELDS));
        this.saving.set(false);
      },
    });
  }

  private changes(): StaffChanges {
    const changes: StaffChanges = {
      name: this.form.name.trim(),
      email: this.form.email.trim(),
      phone: this.form.phone.trim(),
      role: this.form.role,
      status: this.form.status,
    };
    if (this.form.password) changes.password = this.form.password;
    return changes;
  }
}
