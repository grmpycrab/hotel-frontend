import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HotelSettings } from '../../core/models/api.models';
import { HotelSettingsService } from '../../core/services/hotel-settings.service';
import { TenantService } from '../../core/services/tenant.service';
import { AuthService } from '../../core/services/auth.service';
import { Button, Control, ErrorState, friendlyError, PageHeader, PREVIEW_LOCK_REASON, PreviewLock, Skeleton, ToastService } from '../../shared/ui';

/**
 * Operational settings for the hotel admin's own hotel. One switch so far:
 * whether front desk may check out a guest who still owes money. Saved as
 * soon as it changes; a super admin previewing as hotel admin sees it locked.
 */
@Component({
  selector: 'app-hotel-settings',
  imports: [FormsModule, PageHeader, ErrorState, Skeleton, Button, PreviewLock, Control],
  template: `
    <app-page-header title="Hotel settings" subtitle="How your team works at the front desk" />

    <section class="panel">
      @if (loading()) {
        <app-skeleton variant="text" [count]="3" />
      } @else if (loadError()) {
        <app-error-state title="Couldn't load the settings" [error]="loadError()" (retry)="load()" />
      } @else if (settings(); as s) {
        <h2 class="section-title">Check-out</h2>
        <label class="switch">
          <input
            type="checkbox"
            name="allow_frontdesk_checkout_with_balance"
            [ngModel]="s.allow_frontdesk_checkout_with_balance"
            [disabled]="saving() || previewing"
            [attr.aria-description]="previewing ? lockReason : null"
            (ngModelChange)="save({ allow_frontdesk_checkout_with_balance: $event })"
          />
          <span>
            <strong>Front desk may check out guests who still owe money</strong>
            <small>
              They must give a reason, and the booking goes on the Outstanding balances list. Hotel admins can always do this.
              Off: front desk collects the balance first, or asks a hotel admin.
            </small>
          </span>
        </label>

        <h2 class="section-title arrivals">Arrivals</h2>
        <label class="time">
          <strong>Arrival is overdue after</strong>
          <input
            appControl
            type="time"
            name="overdue_arrival_time"
            required
            [ngModel]="s.overdue_arrival_time"
            [disabled]="saving() || previewing"
            [attr.aria-description]="previewing ? lockReason : null"
            (change)="saveTime($any($event.target).value)"
          />
          <small>Front desk and hotel admins are notified about guests not checked in by this time (hotel's time zone).</small>
        </label>
        @if (previewing) {
          <p class="muted">{{ lockReason }}</p>
        }
        @if (error(); as e) {
          <p class="error" role="alert">{{ e }}</p>
          <button appButton appPreviewLock variant="secondary" type="button" (click)="load()">Reload</button>
        }
      }
    </section>
  `,
  styles: `
    .section-title { margin: 0 0 var(--space-3); font: var(--type-section); }
    .switch { display: flex; align-items: flex-start; gap: var(--space-3); cursor: pointer; max-width: 40rem; }
    .switch input { width: 1.25rem; height: 1.25rem; margin-top: 2px; accent-color: var(--primary); }
    .switch span { display: grid; gap: var(--space-1); }
    small { color: var(--text-secondary); font-size: var(--text-sm); }
    .error { margin: var(--space-3) 0; color: var(--danger-text); }
    .arrivals { margin-top: var(--space-5); }
    .time { display: grid; gap: var(--space-1); max-width: 20rem; }
    .time input { max-width: 10rem; }
  `,
})
export class HotelSettingsPage implements OnInit {
  private readonly service = inject(HotelSettingsService);
  private readonly tenant = inject(TenantService);
  private readonly toast = inject(ToastService);
  protected readonly previewing = !!inject(AuthService).user()?.previewing;
  protected readonly lockReason = PREVIEW_LOCK_REASON;

  protected readonly settings = signal<HotelSettings | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<unknown>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.error.set(null);
    this.service.get().subscribe({
      next: (s) => {
        this.settings.set(s);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loadError.set(err);
        this.loading.set(false);
      },
    });
  }

  protected saveTime(value: string): void {
    if (/^\d{2}:\d{2}$/.test(value) && value !== this.settings()?.overdue_arrival_time) this.save({ overdue_arrival_time: value });
  }

  protected save(changes: Partial<HotelSettings>): void {
    const before = this.settings();
    this.settings.update((s) => (s ? { ...s, ...changes } : s));
    this.saving.set(true);
    this.error.set(null);
    this.service.update(changes).subscribe({
      next: (s) => {
        this.settings.set(s);
        this.saving.set(false);
        this.tenant.hotel.update((h) => (h ? { ...h, ...s } : h));
        this.toast.success('Settings saved.');
      },
      error: (err: unknown) => {
        this.settings.set(before);
        this.saving.set(false);
        this.error.set(friendlyError(err));
      },
    });
  }
}
