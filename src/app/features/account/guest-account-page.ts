import { Component, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';

import { AuthService } from '../../core/services/auth.service';
import { GuestAccount, GuestAccountService } from '../../core/services/guest-account.service';
import { apiErrorMessage, apiFieldErrors } from '../../core/utils/api-error';
import { Button, Control, Dialogs, ErrorState, Field, PageHeader, Skeleton, ToastService } from '../../shared/ui';
import { BRAND } from '../../core/config/brand';

/**
 * Guest: their Innora account. Its name and phone prefill new hotel
 * profiles; each hotel keeps its own copy, updated only when the guest asks
 * ("Also update your details at {hotel}?"). Changing the email or deleting
 * the account needs the current password.
 */
@Component({
  selector: 'app-guest-account-page',
  imports: [FormsModule, Button, Control, ErrorState, Field, PageHeader, Skeleton],
  template: `
    <app-page-header title="Your account" [subtitle]="account() ? 'Signed in as ' + account()!.email : null" />

    @if (loading()) {
      <section class="panel"><app-skeleton variant="text" [count]="4" /></section>
    } @else if (loadError()) {
      <section class="panel"><app-error-state title="Couldn't load your account" [error]="loadError()" (retry)="load()" /></section>
    } @else if (account(); as a) {
      <section class="panel" aria-labelledby="details-title">
        <h2 id="details-title">Your details</h2>
        <p class="muted">Used to fill in your details when you first book at a hotel. Hotels keep their own copy.</p>
        <form #d="ngForm" novalidate (ngSubmit)="saveDetails(d)">
          <app-field label="Name" [error]="errors()['name']">
            <input appControl name="name" autocomplete="name" required maxlength="150" [(ngModel)]="details.name" />
          </app-field>
          <app-field label="Phone" helper="Optional" [error]="errors()['phone']">
            <input appControl name="phone" type="tel" autocomplete="tel" maxlength="30" [(ngModel)]="details.phone" />
          </app-field>
          <button appButton type="submit" [loading]="busy() === 'details'">Save details</button>
        </form>
      </section>

      <section class="panel" aria-labelledby="hotels-title">
        <h2 id="hotels-title">Your details at each hotel</h2>
        @if (!a.profiles.length) {
          <p class="muted">You haven't shared your details with any hotel yet.</p>
        } @else {
          <ul class="hotels">
            @for (p of a.profiles; track p.hotel_slug) {
              <li>
                <div>
                  <strong>{{ p.hotel_name }}</strong>
                  <p class="muted">{{ p.name }} · {{ p.email }}{{ p.phone ? ' · ' + p.phone : '' }}</p>
                </div>
                @if (p.differs) {
                  <button appButton type="button" variant="secondary" [loading]="busy() === p.hotel_slug" (click)="sync(p.hotel_slug, p.hotel_name)">
                    Also update your details at {{ p.hotel_name }}
                  </button>
                } @else {
                  <span class="muted">Up to date</span>
                }
              </li>
            }
          </ul>
        }
      </section>

      <section class="panel" aria-labelledby="email-title">
        <h2 id="email-title">Email</h2>
        <form #e="ngForm" novalidate (ngSubmit)="changeEmail(e)">
          <app-field label="Email" [error]="errors()['email']">
            <input appControl name="email" type="email" autocomplete="email" required maxlength="150" [(ngModel)]="emailForm.email" />
          </app-field>
          <app-field label="Current password" [error]="errors()['current_password']">
            <input appControl name="current_password" type="password" autocomplete="current-password" required [(ngModel)]="emailForm.password" />
          </app-field>
          <button appButton variant="secondary" type="submit" [loading]="busy() === 'email'">Change email</button>
        </form>
      </section>

      <section class="panel danger" aria-labelledby="delete-title">
        <h2 id="delete-title">Delete account</h2>
        <p class="muted">Deletes your {{ brand.product }} login. Hotels keep their own records of your stays.</p>
        <form #x="ngForm" novalidate (ngSubmit)="remove(x)">
          <app-field label="Current password" [error]="errors()['delete_password']">
            <input appControl name="delete_password" type="password" autocomplete="current-password" required [(ngModel)]="deletePassword" />
          </app-field>
          <button appButton type="submit" variant="danger" [loading]="busy() === 'delete'">Delete account</button>
        </form>
      </section>
    }
  `,
  styles: `
    :host { display: grid; gap: var(--space-4); }
    h2 { margin: 0 0 var(--space-2); }
    form { display: grid; gap: var(--space-3); max-width: 28rem; }
    form button { justify-self: start; }
    .muted { margin: 0 0 var(--space-3); color: var(--text-secondary); font-size: var(--text-sm); }
    .hotels { display: grid; gap: var(--space-3); margin: 0; padding: 0; list-style: none; }
    .hotels li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-2); }
    .hotels .muted { margin: 0; overflow-wrap: anywhere; }
  `,
})
export class GuestAccountPage {
  protected readonly brand = BRAND;
  private readonly api = inject(GuestAccountService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly dialogs = inject(Dialogs);

  protected readonly account = signal<GuestAccount | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<unknown>(null);
  protected readonly busy = signal<string | null>(null);
  protected readonly errors = signal<Record<string, string>>({});

  protected details = { name: '', phone: '' };
  protected emailForm = { email: '', password: '' };
  protected deletePassword = '';

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.api.get().subscribe({
      next: (a) => this.show(a),
      error: (err: unknown) => {
        this.loading.set(false);
        this.loadError.set(err);
      },
    });
  }

  protected saveDetails(f: NgForm): void {
    if (this.invalid(f)) return;
    this.run('details', this.api.update({ name: this.details.name.trim(), phone: this.details.phone.trim() || null }), 'Details saved');
  }

  protected sync(slug: string, hotel: string): void {
    this.run(slug, this.api.syncProfile(slug), `Your details at ${hotel} were updated`);
  }

  protected changeEmail(f: NgForm): void {
    if (this.invalid(f)) return;
    this.run('email', this.api.changeEmail(this.emailForm.email.trim(), this.emailForm.password), 'Email changed');
  }

  protected remove(f: NgForm): void {
    if (this.invalid(f)) return;
    this.dialogs
      .confirm({
        title: 'Delete your account?',
        message: 'You will be signed out and can no longer sign in with this email. Hotels keep their own records of your stays.',
        confirmLabel: 'Delete account',
      })
      .subscribe((yes) => {
        if (!yes) return;
        this.busy.set('delete');
        this.errors.set({});
        this.api.delete(this.deletePassword).subscribe({
          next: () => {
            this.toast.success('Your account was deleted');
            this.auth.logout();
          },
          error: (err: unknown) => this.failed(err, { current_password: 'delete_password' }),
        });
      });
  }

  private run(key: string, request: ReturnType<GuestAccountService['get']>, done: string): void {
    this.busy.set(key);
    this.errors.set({});
    request.subscribe({
      next: (a) => {
        this.show(a);
        this.toast.success(done);
      },
      error: (err: unknown) => this.failed(err),
    });
  }

  private show(a: GuestAccount): void {
    this.account.set(a);
    this.details = { name: a.name, phone: a.phone ?? '' };
    this.emailForm = { email: a.email, password: '' };
    this.loading.set(false);
    this.busy.set(null);
  }

  private failed(err: unknown, rename: Record<string, string> = {}): void {
    this.busy.set(null);
    const fields = apiFieldErrors(err);
    if (Object.keys(fields).length) {
      this.errors.set(Object.fromEntries(Object.entries(fields).map(([k, v]) => [rename[k] ?? k, v])));
    } else {
      this.toast.error(apiErrorMessage(err, 'Something went wrong. Please try again.'));
    }
  }

  private invalid(f: NgForm): boolean {
    if (f.invalid) {
      Object.values(f.controls).forEach((c) => c.markAsTouched());
      return true;
    }
    return false;
  }
}
