import { DatePipe } from '@angular/common';
import { DIALOG_DATA } from '@angular/cdk/dialog';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { RatePlan, RoomType } from '../../../core/models/api.models';
import { RoomsService } from '../../../core/services/rooms.service';
import { TenantService } from '../../../core/services/tenant.service';
import { addDaysIso } from '../../../core/utils/dates';
import { apiFieldErrors } from '../../../core/utils/api-error';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { Button, Control, Dialogs, Drawer, EmptyState, ErrorState, Field, formError,
  friendlyError, OverflowMenu, PreviewLock, Skeleton, ToastService } from '../../../shared/ui';

/** fields this form shows API errors next to (see formError) */
const FIELDS = ['name', 'start_date', 'end_date', 'price'];

interface Day {
  iso: string;
  /** 1–31, or null for padding before the 1st */
  day: number | null;
  price: string;
  plan: RatePlan | null;
  weekend: boolean;
  past: boolean;
}

/**
 * The plan that sets the price for a night, by the API's rule: among plans
 * covering the date, a promo wins, then the plan that starts latest.
 */
export function planFor(plans: RatePlan[], iso: string): RatePlan | null {
  let best: RatePlan | null = null;
  for (const p of plans) {
    if (p.start_date > iso || p.end_date < iso) continue;
    // same order as BookingModel: is_promo DESC, start_date DESC, id DESC
    const key = (x: RatePlan) => [Number(x.is_promo), x.start_date, x.id] as const;
    if (!best || compare(key(p), key(best)) > 0) best = p;
  }
  return best;
}

function compare(a: readonly [number, string, number], b: readonly [number, string, number]): number {
  return a[0] - b[0] || a[1].localeCompare(b[1]) || a[2] - b[2];
}

/**
 * Rate plans of one room type, in a drawer: a month calendar with the price
 * of every night (weekends and plan-priced nights colored), the plan list,
 * and a form to add one.
 */
@Component({
  selector: 'app-rate-plans',
  imports: [DatePipe, FormsModule, IconComponent, MoneyPipe, Button, Control, Drawer, EmptyState, ErrorState, Field, OverflowMenu, PreviewLock, Skeleton],
  templateUrl: './rate-plans.html',
  styleUrl: './rate-plans.scss',
})
export class RatePlans implements OnInit {
  /** the hotel's currency, passed to the pure money pipe */
  protected readonly currency = inject(TenantService).currency;
  protected readonly type = inject<RoomType>(DIALOG_DATA);
  private readonly rooms = inject(RoomsService);
  private readonly dialogs = inject(Dialogs);
  private readonly toast = inject(ToastService);
  private readonly today = inject(TenantService).today();

  protected readonly plans = signal<RatePlan[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<unknown>(null);
  protected readonly saving = signal(false);
  /** plan being deleted (its button shows a spinner) */
  protected readonly deletingId = signal<number | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly errors = signal<Record<string, string>>({});

  /** first day of the month shown */
  protected readonly month = signal(this.today.slice(0, 8) + '01');
  protected plan = emptyPlan();

  /** the add-plan form has something typed in it */
  protected isDirty(): boolean {
    return JSON.stringify(this.plan) !== JSON.stringify(emptyPlan());
  }

  protected readonly weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  protected readonly days = computed<Day[]>(() => {
    const first = this.month();
    const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday first
    const padding: Day[] = Array.from({ length: lead }, (_, i) => ({
      iso: `pad-${i}`, day: null, price: '', plan: null, weekend: false, past: false,
    }));
    const days: Day[] = [];
    for (let iso = first; iso.slice(0, 7) === first.slice(0, 7); iso = addDaysIso(iso, 1)) {
      const plan = planFor(this.plans(), iso);
      const dow = new Date(`${iso}T00:00:00Z`).getUTCDay();
      days.push({ iso, day: Number(iso.slice(8)), price: plan?.price ?? this.type.base_rate, plan, weekend: dow === 0 || dow === 6, past: iso < this.today });
    }
    return [...padding, ...days];
  });

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.rooms.ratePlans(this.type.id).subscribe({
      next: (plans) => {
        this.plans.set(sortPlans(plans));
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loadError.set(err);
        this.loading.set(false);
      },
    });
  }

  protected shiftMonth(by: number): void {
    const d = new Date(`${this.month()}T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + by);
    this.month.set(d.toISOString().slice(0, 10));
  }

  protected addPlan(): void {
    this.saving.set(true);
    this.error.set(null);
    this.errors.set({});
    this.rooms
      .createRatePlan(this.type.id, { ...this.plan, name: this.plan.name.trim(), price: String(this.plan.price).trim() })
      .subscribe({
        next: (created) => {
          this.plans.update((list) => sortPlans([...list, created]));
          this.toast.success(`Rate plan "${created.name}" added.`);
          this.plan = emptyPlan();
          this.saving.set(false);
        },
        error: (err: unknown) => {
          this.errors.set(apiFieldErrors(err));
          this.error.set(formError(err, this.errors(), FIELDS));
          this.saving.set(false);
        },
      });
  }

  protected deletePlan(plan: RatePlan): void {
    this.dialogs
      .confirm({
        title: 'Delete this rate plan?',
        message: 'Nights it covered go back to the base rate. Existing bookings keep their prices.',
        affects: [`${plan.name}: ${plan.start_date} to ${plan.end_date}`],
        confirmLabel: 'Delete plan',
        cancelLabel: 'Keep plan',
      })
      .subscribe((ok) => {
        if (!ok) return;
        this.deletingId.set(plan.id);
        this.rooms.deleteRatePlan(plan.id).subscribe({
          next: () => {
            this.deletingId.set(null);
            this.plans.update((list) => list.filter((p) => p.id !== plan.id));
            this.toast.success(`Rate plan "${plan.name}" deleted.`, { label: 'Undo', run: () => this.restorePlan(plan) });
          },
          error: (err: unknown) => {
            this.deletingId.set(null);
            this.toast.error(friendlyError(err));
          },
        });
      });
  }

  /** Undo for a delete: the API has no restore, so the same plan is created again (new id). */
  private restorePlan(plan: RatePlan): void {
    const { name, start_date, end_date, price, is_promo } = plan;
    this.rooms.createRatePlan(this.type.id, { name, start_date, end_date, price, is_promo }).subscribe({
      next: (created) => {
        this.plans.update((list) => sortPlans([...list, created]));
        this.toast.success(`Rate plan "${created.name}" restored.`);
      },
      error: (err: unknown) => this.toast.error(friendlyError(err)),
    });
  }
}

function sortPlans(plans: RatePlan[]): RatePlan[] {
  return [...plans].sort((a, b) => a.start_date.localeCompare(b.start_date));
}

function emptyPlan() {
  return { name: '', start_date: '', end_date: '', price: '', is_promo: false };
}
