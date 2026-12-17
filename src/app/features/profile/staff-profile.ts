import { Component, inject, OnInit, signal } from '@angular/core';
import { AuthService } from '../../core/services/auth.service';
import { NotificationPreference, NotificationsService, NotificationType } from '../../core/services/notifications.service';
import { ErrorState, friendlyError, PageHeader, PREVIEW_LOCK_REASON, ToastService } from '../../shared/ui';

const ROLE_LABEL: Record<string, string> = { hotel_admin: 'Hotel admin', front_desk: 'Front desk', accounting: 'Accounting' };

/**
 * The signed-in staff member's own page: name and login ID (read-only), and
 * which notifications they get (only the types their role receives). Each
 * switch saves as soon as it changes. Change password will move here later.
 */
@Component({
  selector: 'app-staff-profile',
  imports: [PageHeader, ErrorState],
  template: `
    <app-page-header title="Your profile" />

    <section class="panel" aria-labelledby="who-title">
      <h2 id="who-title" class="section-title">Account</h2>
      <dl class="facts">
        <div><dt>Name</dt><dd>{{ user()?.name }}</dd></div>
        <div><dt>Login ID</dt><dd>{{ user()?.username ?? user()?.email }}</dd></div>
        <div><dt>Role</dt><dd>{{ roleLabel }}</dd></div>
      </dl>
      <p class="muted">Ask a hotel admin to change your name or login ID.</p>
    </section>

    <section class="panel" aria-labelledby="notif-title">
      <h2 id="notif-title" class="section-title">Notifications</h2>
      <p class="muted">Choose what shows up under the bell. You're never notified about your own actions.</p>
      @if (loadError()) {
        <app-error-state title="Couldn't load your notification settings" [error]="loadError()" (retry)="load()" />
      } @else {
        <ul class="switches" [attr.aria-busy]="prefs() === null || null">
          @if (prefs() === null) {
            @for (i of [0, 1, 2]; track i) {
              <li class="switch"><span class="box app-bone"></span><span><strong><span class="app-bone" style="--w: 16rem"></span></strong></span></li>
            }
          } @else {
            @for (p of prefs()!; track p.type) {
              <li>
                <label class="switch">
                  <input
                    type="checkbox"
                    [name]="p.type"
                    [checked]="p.enabled"
                    [disabled]="saving() === p.type || previewing"
                    [attr.aria-description]="previewing ? lockReason : null"
                    (change)="toggle(p.type, $any($event.target))"
                  />
                  <span>
                    <strong>{{ p.label }}</strong>
                    @if (!p.default) { <small>Off unless you turn it on</small> }
                  </span>
                </label>
              </li>
            }
          }
        </ul>
        @if (previewing) { <p class="muted">{{ lockReason }}</p> }
      }
    </section>
  `,
  styles: `
    .section-title { margin: 0 0 var(--space-3); font: var(--type-section); }
    .facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: var(--space-3); margin: 0 0 var(--space-3); }
    .facts dt { font: var(--type-label); color: var(--text-secondary); }
    .facts dd { margin: 0; font: var(--type-body); }
    .switches { display: grid; gap: var(--space-3); margin: var(--space-3) 0 0; padding: 0; list-style: none; max-width: 40rem; }
    .switch { display: flex; align-items: flex-start; gap: var(--space-3); cursor: pointer; }
    .switch input, .switch .box { flex: none; width: 1.25rem; height: 1.25rem; margin-top: 2px; accent-color: var(--primary); }
    .switch span { display: grid; gap: var(--space-1); }
    small { color: var(--text-secondary); font: var(--type-meta); }
  `,
})
export class StaffProfilePage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly api = inject(NotificationsService);
  private readonly toast = inject(ToastService);

  protected readonly user = this.auth.user;
  protected readonly roleLabel = ROLE_LABEL[this.auth.user()?.role ?? ''] ?? '';
  protected readonly previewing = !!this.auth.user()?.previewing;
  protected readonly lockReason = PREVIEW_LOCK_REASON;
  /** null while loading */
  protected readonly prefs = signal<NotificationPreference[] | null>(null);
  protected readonly loadError = signal<unknown>(null);
  protected readonly saving = signal<NotificationType | null>(null);

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loadError.set(null);
    this.prefs.set(null);
    this.api.preferences().subscribe({ next: (p) => this.prefs.set(p), error: (e: unknown) => this.loadError.set(e) });
  }

  protected toggle(type: NotificationType, input: HTMLInputElement): void {
    const on = input.checked;
    this.saving.set(type);
    this.api.savePreferences({ [type]: on }).subscribe({
      next: (p) => {
        this.prefs.set(p);
        this.saving.set(null);
        this.toast.success(on ? 'Turned on' : 'Turned off');
      },
      error: (e: unknown) => {
        this.saving.set(null);
        input.checked = !on; // put the switch back
        this.toast.error(friendlyError(e));
      },
    });
  }
}
