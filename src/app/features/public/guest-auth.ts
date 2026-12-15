import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';

import { AuthUser } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { apiErrorMessage, apiFieldErrors } from '../../core/utils/api-error';
import { Button, Control, Field } from '../../shared/ui';

/**
 * Guest sign-in / sign-up for one hotel's public page (accounts there are
 * per hotel). Emits the signed-in user; the caller decides what's next.
 */
@Component({
  selector: 'app-guest-auth',
  imports: [FormsModule, Field, Control, Button],
  template: `
    <div class="tabs" role="tablist" aria-label="Account">
      <button type="button" role="tab" id="tab-in" aria-controls="auth-form" [attr.aria-selected]="mode() === 'in'" (click)="switchTo('in')">
        Sign in
      </button>
      <button type="button" role="tab" id="tab-up" aria-controls="auth-form" [attr.aria-selected]="mode() === 'up'" (click)="switchTo('up')">
        Create account
      </button>
    </div>

    <form id="auth-form" #f="ngForm" novalidate role="tabpanel" [attr.aria-labelledby]="mode() === 'in' ? 'tab-in' : 'tab-up'" (ngSubmit)="submit(f)">
      <p class="muted intro">
        @if (mode() === 'in') {
          Sign in with your {{ hotelName() }} guest account.
        } @else {
          New here? Create a guest account for {{ hotelName() }}. It takes a minute.
        }
      </p>

      @if (mode() === 'up') {
        <app-field label="Full name" [error]="shown(f, 'name') ? errors()['name'] || 'Enter your name.' : errors()['name']">
          <input appControl name="name" autocomplete="name" required maxlength="150" [(ngModel)]="form.name" />
        </app-field>
      }
      <app-field label="Email" [error]="shown(f, 'email') ? errors()['email'] || 'Enter a valid email.' : errors()['email']">
        <input appControl name="email" type="email" autocomplete="email" required email maxlength="150" [(ngModel)]="form.email" />
      </app-field>
      <app-field
        label="Password"
        [helper]="mode() === 'up' ? 'At least 8 characters' : null"
        [error]="shown(f, 'password') ? errors()['password'] || (mode() === 'up' ? 'Use at least 8 characters.' : 'Enter your password.') : errors()['password']"
      >
        <input
          appControl
          name="password"
          type="password"
          required
          [minlength]="mode() === 'up' ? 8 : 0"
          maxlength="72"
          [autocomplete]="mode() === 'up' ? 'new-password' : 'current-password'"
          [(ngModel)]="form.password"
        />
      </app-field>
      @if (mode() === 'up') {
        <app-field label="Phone" optional [error]="errors()['phone']">
          <input appControl name="phone" type="tel" autocomplete="tel" maxlength="30" [(ngModel)]="form.phone" />
        </app-field>
      }

      @if (error(); as message) {
        <p class="error" role="alert">{{ message }}</p>
      }
      <button appButton type="submit" class="submit" [loading]="busy()">
        {{ mode() === 'in' ? 'Sign in' : 'Create account' }}
      </button>
    </form>
  `,
  styles: `
    :host { display: block; }
    .tabs {
      display: flex;
      gap: var(--space-1);
      padding: var(--space-1);
      margin-bottom: var(--space-4);
      border-radius: var(--radius-pill);
      background: var(--surface-muted);
    }
    .tabs button {
      flex: 1;
      padding: var(--space-2) var(--space-3);
      border: 0;
      border-radius: var(--radius-pill);
      background: transparent;
      color: var(--text-secondary);
      font: inherit;
      font-weight: var(--weight-strong);
      cursor: pointer;
    }
    .tabs button[aria-selected='true'] { background: var(--surface); color: var(--text); box-shadow: var(--shadow-card); }
    .tabs button:focus-visible { outline: none; box-shadow: var(--focus-ring); }
    form { display: grid; gap: var(--space-3); }
    .intro { margin: 0; }
    .submit { width: 100%; }
  `,
})
export class GuestAuth {
  private readonly auth = inject(AuthService);

  readonly slug = input.required<string>();
  readonly hotelName = input('this hotel');
  readonly signedIn = output<AuthUser>();

  protected readonly mode = signal<'in' | 'up'>('in');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly errors = signal<Record<string, string>>({});
  private submitted = false;

  protected form = { name: '', email: '', password: '', phone: '' };

  protected switchTo(mode: 'in' | 'up'): void {
    this.mode.set(mode);
    this.error.set(null);
    this.errors.set({});
    this.submitted = false;
  }

  /** Client-side message for a control once the guest tried to submit or left it. */
  protected shown(f: NgForm, name: string): boolean {
    const c = f.controls[name];
    return !!c && c.invalid && (c.touched || this.submitted);
  }

  protected submit(f: NgForm): void {
    this.submitted = true;
    this.errors.set({});
    this.error.set(null);
    if (f.invalid) {
      Object.values(f.controls).forEach((c) => c.markAsTouched());
      return;
    }
    this.busy.set(true);
    const email = this.form.email.trim();
    const request =
      this.mode() === 'in'
        ? this.auth.publicLogin(this.slug(), email, this.form.password)
        : this.auth.register(this.slug(), {
            name: this.form.name.trim(),
            email,
            password: this.form.password,
            phone: this.form.phone.trim() || null,
          });
    request.subscribe({
      next: (user) => {
        this.busy.set(false);
        this.signedIn.emit(user);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.errors.set(apiFieldErrors(err));
        this.error.set(apiErrorMessage(err, 'Something went wrong. Please try again.'));
      },
    });
  }
}
