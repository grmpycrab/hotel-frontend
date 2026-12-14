import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { StaffMember, StaffRole } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { StaffChanges, StaffService } from '../../core/services/staff.service';
import { apiErrorMessage, apiFieldErrors } from '../../core/utils/api-error';
import { IconComponent } from '../../shared/components/icon/icon.component';

interface StaffForm {
  name: string;
  email: string;
  phone: string;
  role: StaffRole;
  status: 'active' | 'inactive';
  /** required for new accounts; optional reset when editing */
  password: string;
}

/** hotel_admin: staff accounts of their own hotel (roles stay split: front_desk / accounting). */
@Component({
  selector: 'app-staff-list',
  imports: [FormsModule, IconComponent],
  templateUrl: './staff-list.html',
})
export class StaffList implements OnInit {
  private readonly staff = inject(StaffService);

  protected readonly myId = inject(AuthService).user()?.id ?? null;
  protected readonly roles: StaffRole[] = ['hotel_admin', 'front_desk', 'accounting'];

  protected readonly members = signal<StaffMember[]>([]);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly fieldErrors = signal<Record<string, string>>({});

  /** null = closed, 0 = new account */
  protected readonly editingId = signal<number | null>(null);
  protected form: StaffForm = emptyForm();

  ngOnInit(): void {
    this.staff.list().subscribe({
      next: (list) => {
        this.members.set(list);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(apiErrorMessage(err, 'Could not load staff.'));
        this.loading.set(false);
      },
    });
  }

  protected startCreate(): void {
    this.form = emptyForm();
    this.fieldErrors.set({});
    this.editingId.set(0);
  }

  protected startEdit(m: StaffMember): void {
    this.form = { name: m.name, email: m.email, phone: m.phone ?? '', role: m.role, status: m.status, password: '' };
    this.fieldErrors.set({});
    this.editingId.set(m.id);
  }

  protected save(): void {
    const id = this.editingId();
    if (id === null) return;

    this.saving.set(true);
    this.error.set(null);
    this.fieldErrors.set({});

    const request =
      id === 0
        ? this.staff.create({
            name: this.form.name.trim(),
            email: this.form.email.trim(),
            password: this.form.password,
            role: this.form.role,
            phone: this.form.phone.trim() || undefined,
          })
        : this.staff.update(id, this.changes());

    request.subscribe({
      next: (saved) => {
        this.members.update((list) =>
          (id === 0 ? [...list, saved] : list.map((m) => (m.id === saved.id ? saved : m))).sort((a, b) =>
            a.name.localeCompare(b.name),
          ),
        );
        this.saving.set(false);
        this.editingId.set(null);
      },
      error: (err: unknown) => {
        this.error.set(apiErrorMessage(err, 'Could not save the staff account.'));
        this.fieldErrors.set(apiFieldErrors(err));
        this.saving.set(false);
      },
    });
  }

  private changes(): StaffChanges {
    const changes: StaffChanges = {
      name: this.form.name.trim(),
      phone: this.form.phone.trim(),
      role: this.form.role,
      status: this.form.status,
    };
    if (this.form.password) {
      changes.password = this.form.password;
    }
    return changes;
  }
}

function emptyForm(): StaffForm {
  return { name: '', email: '', phone: '', role: 'front_desk', status: 'active', password: '' };
}
