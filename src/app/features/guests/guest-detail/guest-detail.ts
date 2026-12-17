import { DatePipe, formatDate } from '@angular/common';
import { facts, plural } from '../../../core/utils/plural';
import { booleanAttribute, Component, computed, HostListener, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Booking, Guest } from '../../../core/models/api.models';
import { GuestsService } from '../../../core/services/guests.service';
import { apiFieldErrors } from '../../../core/utils/api-error';
import { daysBetween } from '../../../core/utils/dates';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  Avatar,
  Button,
  Control,
  ErrorState,
  Field,
  formError,
  friendlyError,
  PageHeader,
  PreviewLock,
  Skeleton,
  StatusPill,
  ToastService,
  DISCARD_CHANGES,
  Dialogs,
  HasUnsavedChanges,
} from '../../../shared/ui';
import { DetailLink } from '../../details/detail-link';
import { emptyGuest } from '../guest-form';
import { TenantService } from '../../../core/services/tenant.service';

/** fields this form shows API errors next to (see formError) */
const FIELDS = ['name', 'email', 'phone', 'id_number'];

/** Stays that count towards history and spend (the guest actually came). */
const STAYED = ['checked_in', 'checked_out'];

/**
 * One guest: profile summary (stays, nights, spend, tags), stay history and
 * editable contact details. Also the content of the guest drawer.
 */
@Component({
  selector: 'app-guest-detail',
  imports: [MoneyPipe, DatePipe, FormsModule, Avatar, Button, Control, ErrorState, Field, PageHeader, PreviewLock, Skeleton, StatusPill, DetailLink],
  templateUrl: './guest-detail.html',
  styleUrl: './guest-detail.scss',
})
export class GuestDetail implements OnInit, HasUnsavedChanges {
  /** the hotel's currency, passed to the pure money pipe */
  protected readonly currency = inject(TenantService).currency;
  /** route param */
  readonly id = input.required<string>();
  /** shown inside a detail drawer: no page header (the drawer has its own title) */
  readonly embedded = input(false, { transform: booleanAttribute });

  private readonly guests = inject(GuestsService);
  private readonly toast = inject(ToastService);

  protected readonly guest = signal<Guest | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<unknown>(null);
  protected readonly editing = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly fieldErrors = signal<Record<string, string>>({});
  protected form = emptyGuest();
  /** the form as it was when editing started */
  private pristine = '';
  private readonly dialogs = inject(Dialogs);

  protected readonly history = computed<Booking[]>(() =>
    [...(this.guest()?.bookings ?? [])].sort((a, b) => b.check_in.localeCompare(a.check_in)),
  );

  protected readonly stats = computed(() => {
    const stayed = this.history().filter((b) => STAYED.includes(b.status));
    return {
      stays: stayed.length,
      nights: stayed.reduce((n, b) => n + daysBetween(b.check_in, b.check_out), 0),
      /** booked total of stays the guest came for */
      spent: stayed.reduce((sum, b) => sum + Number(b.total_price), 0),
      last: stayed[0]?.check_in ?? null,
      noShows: this.history().filter((b) => b.status === 'no_show').length,
    };
  });

  /** stays, nights and when they were last here */
  protected readonly subtitle = computed(() => {
    if (!this.guest()) return null;
    const s = this.stats();
    if (!s.stays) return 'No stays yet';
    return facts(plural(s.stays, 'stay'), plural(s.nights, 'night'), s.last ? `last ${formatDate(s.last, 'MMM y', 'en-US')}` : null);
  });

  /** Tags we can derive from the booking history. VIP / Blacklisted need API support. */
  protected readonly tags = computed(() => {
    // tone = a status pill value (fixed colours: green good, blue information, red no-show)
    const tags: { label: string; tone: 'success' | 'info' | 'no_show' }[] = [];
    const s = this.stats();
    if (s.stays >= 2) tags.push({ label: 'Returning', tone: 'success' });
    if (this.guest()?.has_account) tags.push({ label: 'Online account', tone: 'info' });
    if (s.noShows > 0) tags.push({ label: `${s.noShows} no-show${s.noShows > 1 ? 's' : ''}`, tone: 'no_show' });
    return tags;
  });

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.guests.get(Number(this.id())).subscribe({
      next: (guest) => {
        this.setGuest(guest);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loadError.set(err);
        this.loading.set(false);
      },
    });
  }

  protected startEdit(): void {
    const g = this.guest();
    if (g) this.setGuest(g);
    this.pristine = JSON.stringify(this.form);
    this.error.set(null);
    this.fieldErrors.set({});
    this.editing.set(true);
  }

  /** Cancel asks first when the details were changed. */
  protected cancelEdit(): void {
    if (!this.hasUnsavedChanges()) {
      this.editing.set(false);
      return;
    }
    this.dialogs.confirm(DISCARD_CHANGES).subscribe((discard) => {
      if (discard) this.editing.set(false);
    });
  }

  hasUnsavedChanges(): boolean {
    return this.editing() && !this.saving() && JSON.stringify(this.form) !== this.pristine;
  }

  /** Browser close / reload with unsaved edits asks first. */
  @HostListener('window:beforeunload', ['$event'])
  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges()) event.preventDefault();
  }

  protected save(): void {
    this.saving.set(true);
    this.error.set(null);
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
          this.toast.success('Guest details saved.');
          this.saving.set(false);
          this.editing.set(false);
        },
        error: (err: unknown) => {
          this.fieldErrors.set(apiFieldErrors(err));
          this.error.set(formError(err, this.fieldErrors(), FIELDS));
          this.saving.set(false);
        },
      });
  }

  protected nights(b: Booking): number {
    return daysBetween(b.check_in, b.check_out);
  }

  private setGuest(guest: Guest): void {
    this.guest.set(guest);
    this.form = { name: guest.name, email: guest.email ?? '', phone: guest.phone ?? '', id_number: guest.id_number ?? '' };
  }
}
