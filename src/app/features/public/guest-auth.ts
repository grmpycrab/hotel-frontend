import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, input, OnInit, output, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';

import { AuthUser } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { apiErrorMessage, apiFieldErrors, GuestStep, guestStep } from '../../core/utils/api-error';
import { Button, Control, Field } from '../../shared/ui';
import { BRAND } from '../../core/config/brand';

/**
 * Guest sign-in / sign-up on one hotel's public page, with the guest's
 * Innora account (one login for every hotel). Emits the signed-in user;
 * the caller decides what's next.
 *
 * Steps the API can ask for:
 * - consent: first sign-in at this hotel. The guest's name, email and phone
 *   are shared with the hotel only after they agree.
 * - reset: they signed in with an old password that was not kept when
 *   their per-hotel accounts were combined; they choose a new one.
 * A guest already signed in at another hotel (same site, e.g. /h/... in
 * development) is switched over with a one-time code, no password needed.
 */
@Component({
  selector: 'app-guest-auth',
  imports: [FormsModule, Field, Control, Button],
  template: `
    @switch (step()?.code) {
      @case ('consent_required') {
        <section class="step" aria-labelledby="consent-title">
          <h3 id="consent-title">{{ step()!.message }}</h3>
          <p class="muted">You're signed in to your {{ brand.product }} account. {{ hotelName() }} will get a copy of:</p>
          <dl class="details">
            <dt>Name</dt><dd>{{ step()!.data.details?.name }}</dd>
            <dt>Email</dt><dd>{{ step()!.data.details?.email }}</dd>
            <dt>Phone</dt><dd>{{ step()!.data.details?.phone || 'Not given' }}</dd>
          </dl>
          <p class="muted small">Your stays and reviews at other hotels are never shared.</p>
          @if (error(); as message) {
            <p class="error" role="alert">{{ message }}</p>
          }
          <div class="actions">
            <button appButton type="button" variant="secondary" (click)="cancelStep()">Not now</button>
            <button appButton type="button" [loading]="busy()" (click)="consent()">Share and continue</button>
          </div>
        </section>
      }
      @case ('password_reset_required') {
        <form class="step" #r="ngForm" novalidate aria-labelledby="reset-title" (ngSubmit)="reset(r)">
          <h3 id="reset-title">Choose a new password</h3>
          <p class="muted">{{ step()!.message }}</p>
          <app-field label="New password" helper="At least 8 characters" [error]="shown(r, 'new_password') ? errors()['new_password'] || 'Use at least 8 characters.' : errors()['new_password']">
            <input appControl name="new_password" type="password" autocomplete="new-password" required minlength="8" maxlength="72" [(ngModel)]="newPassword" />
          </app-field>
          @if (error(); as message) {
            <p class="error" role="alert">{{ message }}</p>
          }
          <div class="actions">
            <button appButton type="button" variant="secondary" (click)="cancelStep()">Cancel</button>
            <button appButton type="submit" [loading]="busy()">Save and sign in</button>
          </div>
        </form>
      }
      @default {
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
          Sign in with your {{ brand.product }} guest account.
        } @else {
          New here? Create an {{ brand.product }} guest account. Your name, email and phone are shared with {{ hotelName() }}.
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
      }
    }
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
    .step { display: grid; gap: var(--space-3); }
    .step h3 { margin: 0; font-size: var(--text-lg); }
    .step p { margin: 0; }
    .small { font-size: var(--text-sm); }
    .details { display: grid; grid-template-columns: auto 1fr; gap: var(--space-1) var(--space-3); margin: 0; }
    .details dt { color: var(--text-secondary); }
    .details dd { margin: 0; overflow-wrap: anywhere; }
    .actions { display: flex; gap: var(--space-2); justify-content: flex-end; flex-wrap: wrap; }
  `,
})
export class GuestAuth implements OnInit {
  protected readonly brand = BRAND;
  private readonly auth = inject(AuthService);

  readonly slug = input.required<string>();
  readonly hotelName = input('this hotel');
  readonly signedIn = output<AuthUser>();

  protected readonly mode = signal<'in' | 'up'>('in');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly errors = signal<Record<string, string>>({});
  /** A step the API asked for (consent, new password), shown instead of the form. */
  protected readonly step = signal<GuestStep | null>(null);
  private submitted = false;

  protected form = { name: '', email: '', password: '', phone: '' };
  protected newPassword = '';

  /** Signed in as a guest at another hotel: continue here without the password. */
  ngOnInit(): void {
    const user = this.auth.user();
    if (user?.role !== 'guest' || user.hotel_slug === this.slug() || user.previewing) {
      return;
    }
    this.busy.set(true);
    this.auth.handoffCode(this.slug()).subscribe({
      next: (code) => this.auth.exchangeHandoff(this.slug(), code).subscribe(this.handlers()),
      error: () => this.busy.set(false), // e.g. session expired: just show the form
    });
  }

  protected consent(): void {
    const token = this.step()?.data.consent_token;
    if (!token) return;
    this.busy.set(true);
    this.error.set(null);
    this.auth.consent(this.slug(), token).subscribe(this.handlers());
  }

  protected reset(f: NgForm): void {
    this.submitted = true;
    this.errors.set({});
    if (f.invalid) {
      Object.values(f.controls).forEach((c) => c.markAsTouched());
      return;
    }
    const token = this.step()?.data.reset_token;
    if (!token) return;
    this.busy.set(true);
    this.error.set(null);
    this.auth.passwordReset(this.slug(), token, this.newPassword).subscribe(this.handlers());
  }

  protected cancelStep(): void {
    this.step.set(null);
    this.error.set(null);
    this.errors.set({});
    this.newPassword = '';
    this.submitted = false;
  }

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
    request.subscribe(this.handlers());
  }

  private handlers() {
    return {
      next: (user: AuthUser) => {
        this.busy.set(false);
        this.step.set(null);
        this.signedIn.emit(user);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        const next = guestStep(err);
        if (next) {
          // the API asks for a step first (consent, new password)
          this.cancelStep();
          this.step.set(next);
          return;
        }
        // A step's token that expired or was used (401) ends the step: the
        // guest signs in again. Field errors (422) stay on the step's form.
        if (this.step() && !(err instanceof HttpErrorResponse && err.status === 422)) {
          this.cancelStep();
        }
        this.errors.set(apiFieldErrors(err));
        this.error.set(apiErrorMessage(err, 'Something went wrong. Please try again.'));
      },
    };
  }
}
