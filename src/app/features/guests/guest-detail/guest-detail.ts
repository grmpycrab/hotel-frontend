import { DatePipe } from '@angular/common';
import { booleanAttribute, Component, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { Guest } from '../../../core/models/api.models';
import { GuestsService } from '../../../core/services/guests.service';
import { apiErrorMessage, apiFieldErrors } from '../../../core/utils/api-error';
import { emptyGuest } from '../guest-form';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { PageHeader, PreviewLock } from '../../../shared/ui';

/** One guest record: edit details, see their bookings at this hotel. */
@Component({
  selector: 'app-guest-detail',
  imports: [MoneyPipe, DatePipe, FormsModule, RouterLink, IconComponent, PageHeader, PreviewLock],
  templateUrl: './guest-detail.html',
})
export class GuestDetail implements OnInit {
  /** route param */
  readonly id = input.required<string>();
  /** shown inside a detail drawer: no page header (the drawer has its own title) */
  readonly embedded = input(false, { transform: booleanAttribute });

  private readonly guests = inject(GuestsService);

  protected readonly guest = signal<Guest | null>(null);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly fieldErrors = signal<Record<string, string>>({});
  protected form = emptyGuest();

  ngOnInit(): void {
    this.guests.get(Number(this.id())).subscribe({
      next: (guest) => {
        this.setGuest(guest);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(apiErrorMessage(err, 'Could not load the guest.'));
        this.loading.set(false);
      },
    });
  }

  protected save(): void {
    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);
    this.fieldErrors.set({});

    this.guests
      .update(Number(this.id()), {
        name: this.form.name.trim(),
        email: this.form.email.trim(),
        phone: this.form.phone.trim() || null,
        id_number: this.form.id_number.trim() || null,
      })
      .subscribe({
        next: (updated) => {
          this.setGuest({ ...updated, bookings: this.guest()?.bookings });
          this.notice.set('Guest updated.');
          this.saving.set(false);
        },
        error: (err: unknown) => {
          this.error.set(apiErrorMessage(err, 'Could not update the guest.'));
          this.fieldErrors.set(apiFieldErrors(err));
          this.saving.set(false);
        },
      });
  }

  private setGuest(guest: Guest): void {
    this.guest.set(guest);
    this.form = { name: guest.name, email: guest.email ?? '', phone: guest.phone ?? '', id_number: guest.id_number ?? '' };
  }
}
