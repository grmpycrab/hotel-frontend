import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { AuthService } from '../../../core/services/auth.service';
import { PublicSiteService } from '../../../core/services/public-site.service';
import { apiErrorMessage } from '../../../core/utils/api-error';
import { IconComponent } from '../../../shared/components/icon/icon.component';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, FormsModule, RouterLink, IconComponent],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly form = inject(NonNullableFormBuilder).group({
    login: ['', Validators.required],
    password: ['', Validators.required],
  });

  protected readonly submitting = signal(false);
  /** Starts with the reason the API ended the previous session, if any. */
  protected readonly error = signal<string | null>(this.route.snapshot.queryParamMap.get('reason'));
  protected readonly showPassword = signal(false);
  /** Hotels to pick from when the email has accounts at more than one (409). */
  protected readonly hotelChoices = signal<{ slug: string; name: string }[]>([]);
  /** Guest signed in with a password their account merge didn't keep: set a new one on that hotel's page. */
  protected readonly resetUrl = signal<string | null>(null);
  private readonly site = inject(PublicSiteService);
  protected hotel = '';

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.submitting.set(true);
    this.error.set(null);
    this.resetUrl.set(null);
    const { login, password } = this.form.getRawValue();

    this.auth.login(login.trim(), password, this.hotelChoices().length ? this.hotel : undefined).subscribe({
      next: (user) => {
        void this.router.navigateByUrl(user.must_change_password ? '/change-password' : this.safeReturnUrl());
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        const hotels = err instanceof HttpErrorResponse && err.status === 409 ? err.error?.errors?.hotels : null;
        if (Array.isArray(hotels) && hotels.length) {
          this.hotelChoices.set(hotels);
          this.hotel = this.hotel || hotels[0].slug;
        }
        const errors = err instanceof HttpErrorResponse ? err.error?.errors : null;
        if (errors?.code === 'password_reset_required' && typeof errors.hotel_slug === 'string') {
          this.resetUrl.set(this.site.hotelPageUrl(errors.hotel_slug));
        }
        this.error.set(apiErrorMessage(err, 'Sign-in failed. Please try again.'));
      },
    });
  }

  /** Only follow in-app paths, never an absolute URL from the query string. */
  private safeReturnUrl(): string {
    const url = this.route.snapshot.queryParamMap.get('returnUrl') ?? '/';
    return url.startsWith('/') && !url.startsWith('//') ? url : '/';
  }
}
