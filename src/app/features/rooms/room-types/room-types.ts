import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { RatePlan, RoomType } from '../../../core/models/api.models';
import { RoomsService, RoomTypeInput } from '../../../core/services/rooms.service';
import { apiErrorMessage, apiFieldErrors } from '../../../core/utils/api-error';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { PageHeader, PreviewLock } from '../../../shared/ui';

interface TypeForm {
  name: string;
  description: string;
  base_rate: string;
  capacity: number;
  /** comma-separated in the form, a list in the API */
  amenities: string;
}

/**
 * hotel_admin: room types (base rate, capacity, amenities) and, per type,
 * date-ranged rate plans that override the base rate night by night.
 */
@Component({
  selector: 'app-room-types',
  imports: [MoneyPipe, DatePipe, FormsModule, IconComponent, PageHeader, PreviewLock],
  templateUrl: './room-types.html',
})
export class RoomTypes implements OnInit {
  private readonly rooms = inject(RoomsService);

  protected readonly types = signal<RoomType[]>([]);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly fieldErrors = signal<Record<string, string>>({});

  /** null = closed, 0 = new type */
  protected readonly editingId = signal<number | null>(null);
  protected form: TypeForm = emptyType();

  /** room type whose rate plans are shown */
  protected readonly plansFor = signal<RoomType | null>(null);
  protected readonly plans = signal<RatePlan[]>([]);
  protected plan = emptyPlan();

  ngOnInit(): void {
    this.rooms.roomTypes().subscribe({
      next: (types) => {
        this.types.set(types);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(apiErrorMessage(err, 'Could not load room types.'));
        this.loading.set(false);
      },
    });
  }

  protected startCreate(): void {
    this.form = emptyType();
    this.fieldErrors.set({});
    this.editingId.set(0);
  }

  protected startEdit(type: RoomType): void {
    this.form = {
      name: type.name,
      description: type.description ?? '',
      base_rate: type.base_rate,
      capacity: type.capacity,
      amenities: (type.amenities ?? []).join(', '),
    };
    this.fieldErrors.set({});
    this.editingId.set(type.id);
  }

  protected saveType(): void {
    const id = this.editingId();
    if (id === null) return;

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
    this.fieldErrors.set({});

    const request = id === 0 ? this.rooms.createRoomType(body) : this.rooms.updateRoomType(id, body);
    request.subscribe({
      next: (saved) => {
        this.types.update((list) =>
          (id === 0 ? [...list, saved] : list.map((t) => (t.id === saved.id ? saved : t))).sort((a, b) =>
            a.name.localeCompare(b.name),
          ),
        );
        this.saving.set(false);
        this.editingId.set(null);
      },
      error: (err: unknown) => this.fail(err, 'Could not save the room type.'),
    });
  }

  protected showPlans(type: RoomType): void {
    this.plansFor.set(type);
    this.plans.set([]);
    this.plan = emptyPlan();
    this.fieldErrors.set({});
    this.rooms.ratePlans(type.id).subscribe({
      next: (plans) => this.plans.set(plans),
      error: (err: unknown) => this.error.set(apiErrorMessage(err, 'Could not load rate plans.')),
    });
  }

  protected addPlan(): void {
    const type = this.plansFor();
    if (!type) return;

    this.saving.set(true);
    this.error.set(null);
    this.fieldErrors.set({});

    this.rooms
      .createRatePlan(type.id, { ...this.plan, name: this.plan.name.trim(), price: String(this.plan.price).trim() })
      .subscribe({
        next: (created) => {
          this.plans.update((list) => [...list, created].sort((a, b) => a.start_date.localeCompare(b.start_date)));
          this.plan = emptyPlan();
          this.saving.set(false);
        },
        error: (err: unknown) => this.fail(err, 'Could not add the rate plan.'),
      });
  }

  protected deletePlan(plan: RatePlan): void {
    if (!confirm(`Delete rate plan "${plan.name}"? Existing bookings keep their prices.`)) return;

    this.rooms.deleteRatePlan(plan.id).subscribe({
      next: () => this.plans.update((list) => list.filter((p) => p.id !== plan.id)),
      error: (err: unknown) => this.error.set(apiErrorMessage(err, 'Could not delete the rate plan.')),
    });
  }

  private fail(err: unknown, fallback: string): void {
    this.error.set(apiErrorMessage(err, fallback));
    this.fieldErrors.set(apiFieldErrors(err));
    this.saving.set(false);
  }
}

function emptyType(): TypeForm {
  return { name: '', description: '', base_rate: '', capacity: 2, amenities: '' };
}

function emptyPlan() {
  return { name: '', start_date: '', end_date: '', price: '', is_promo: false };
}
