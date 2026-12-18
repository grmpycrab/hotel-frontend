import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { AuthService } from '../../../core/services/auth.service';
import { PublicSiteService } from '../../../core/services/public-site.service';
import { apiErrorMessage } from '../../../core/utils/api-error';
import { IconComponent } from '../../../shared/components/icon/icon.component';

/**
 * Staff "forgot password": sends a reset request to the hotel's admins, who
 * set a temporary password (no email involved). The API gives the same reply
 * whether or not the login ID exists.
 */
@Component({
  selector: 'app-forgot-password',
  imports: [ReactiveFormsModule, RouterLink, IconComponent],
  templateUrl: './forgot-password.html',
  styleUrl: '../login/login.scss',
})
export class ForgotPassword {
  private readonly auth = inject(AuthService);
  private readonly publicSite = inject(PublicSiteService);
  /** On a hotel's page (subdomain or /h/{slug}/forgot-password) only its accounts are flagged. */
  private readonly siteSlug =
    this.publicSite.hostSlug ?? inject(ActivatedRoute).snapshot.paramMap.get('slug')?.toLowerCase() ?? null;
  protected readonly loginLink = this.siteSlug !== null && this.publicSite.hostSlug === null
    ? `/h/${encodeURIComponent(this.siteSlug)}/login`
    : '/login';

  protected readonly form = inject(NonNullableFormBuilder).group({
    login: ['', Validators.required],
  });

  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly sent = signal<string | null>(null);

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.submitting.set(true);
    this.error.set(null);

    this.auth.forgotPassword(this.form.getRawValue().login.trim(), this.siteSlug).subscribe({
      next: (message) => {
        this.submitting.set(false);
        this.sent.set(message);
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        this.error.set(apiErrorMessage(err, 'Could not send the request. Please try again.'));
      },
    });
  }
}
