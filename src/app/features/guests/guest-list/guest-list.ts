import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { Guest } from '../../../core/models/api.models';
import { GuestsService } from '../../../core/services/guests.service';
import { apiErrorMessage, apiFieldErrors } from '../../../core/utils/api-error';
import { emptyGuest } from '../guest-form';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { PageHeader, PreviewLock } from '../../../shared/ui';
import { DetailLink } from '../../details/detail-drawer';

const PER_PAGE = 20;

/** Front desk / admin: search guest records and register walk-in guests. */
@Component({
  selector: 'app-guest-list',
  imports: [FormsModule, IconComponent, PageHeader, PreviewLock, DetailLink],
  templateUrl: './guest-list.html',
})
export class GuestList implements OnInit {
  private readonly guests = inject(GuestsService);
  private readonly router = inject(Router);

  protected query = '';
  protected readonly items = signal<Guest[]>([]);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly fieldErrors = signal<Record<string, string>>({});

  protected readonly creating = signal(false);
  protected form = emptyGuest();

  ngOnInit(): void {
    this.load();
  }

  protected search(): void {
    this.page.set(1);
    this.load();
  }

  protected goTo(page: number): void {
    this.page.set(page);
    this.load();
  }

  protected lastPage(): number {
    return Math.max(1, Math.ceil(this.total() / PER_PAGE));
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.guests.list({ q: this.query.trim(), page: this.page(), per_page: PER_PAGE }).subscribe({
      next: (res) => {
        this.items.set(res.items);
        this.total.set(res.pagination.total);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(apiErrorMessage(err, 'Could not load guests.'));
        this.loading.set(false);
      },
    });
  }

  protected create(): void {
    this.saving.set(true);
    this.error.set(null);
    this.fieldErrors.set({});
    this.guests
      .create({
        name: this.form.name.trim(),
        email: this.form.email.trim(),
        phone: this.form.phone.trim() || null,
        id_number: this.form.id_number.trim() || null,
      })
      .subscribe({
        next: (guest) => void this.router.navigate(['/guests', guest.id]),
        error: (err: unknown) => {
          this.error.set(apiErrorMessage(err, 'Could not add the guest.'));
          this.fieldErrors.set(apiFieldErrors(err));
          this.saving.set(false);
        },
      });
  }

  protected openCreate(): void {
    this.form = emptyGuest();
    this.fieldErrors.set({});
    this.creating.set(true);
  }
}
