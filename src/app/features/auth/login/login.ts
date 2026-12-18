import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { AuthService } from '../../../core/services/auth.service';
import { PublicSiteService } from '../../../core/services/public-site.service';
import { apiErrorMessage } from '../../../core/utils/api-error';
import { loginMemory } from '../../../core/utils/login-memory';
import { AssetPipe } from '../../../shared/pipes/asset.pipe';
import { BRAND } from '../../../core/config/brand';
import { BrandMark } from '../../../shared/ui/brand-mark';
import { LoginNetwork } from './login-network';
import { BrandLockup } from '../../../shared/ui/brand-lockup';
import { IconComponent } from '../../../shared/components/icon/icon.component';

@Component({
  selector: 'app-login',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, FormsModule, RouterLink, IconComponent, BrandMark, BrandLockup, AssetPipe, LoginNetwork],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  private readonly site = inject(PublicSiteService);

  /**
   * The hotel whose sign-in page this is: its subdomain (production) or
   * /h/{slug}/login (development). Only its staff may sign in here. null:
   * the platform page (any staff, super_admin, guests).
   */
  protected readonly siteSlug: string | null =
    this.site.hostSlug ?? this.route.snapshot.paramMap.get('slug')?.toLowerCase() ?? null;
  /** remembered login IDs are kept per sign-in page */
  private readonly memoryScope = this.siteSlug ?? 'platform';
  protected readonly forgotLink = this.siteSlug !== null && this.site.hostSlug === null
    ? `/h/${encodeURIComponent(this.siteSlug)}/forgot-password`
    : '/forgot-password';

  /** "Remember username": off unless a login ID was remembered last time. */
  private readonly rememberedLogin = loginMemory.username(this.memoryScope);
  protected readonly remember = signal(this.rememberedLogin !== null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    login: [this.rememberedLogin ?? '', Validators.required],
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
  protected readonly product = BRAND.product;
  protected readonly company = BRAND.company;
  /** the brand panel's spaced-caps line, without the sentence's full stop */
  protected readonly tagline = BRAND.tagline.replace(/\.$/, '');
  protected hotel = '';

  /**
   * The round logo above the form. On a hotel's sign-in page: that hotel's
   * logo (undefined while it loads). null: the Innora mark (the platform
   * page, or a hotel without a logo).
   */
  protected readonly logo = signal<string | null | undefined>(this.siteSlug !== null ? undefined : null);

  constructor() {
    const slug = this.siteSlug;
    if (slug !== null) {
      this.site
        .hotel(slug)
        .pipe(takeUntilDestroyed())
        .subscribe({
          next: (h) => this.logo.set(h.logo_url),
          error: () => this.logo.set(null),
        });
    }
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.submitting.set(true);
    this.error.set(null);
    this.resetUrl.set(null);
    const { login, password } = this.form.getRawValue();

    this.auth.login(login.trim(), password, this.hotelChoices().length ? this.hotel : undefined, this.siteSlug).subscribe({
      next: (user) => {
        loginMemory.setUsername(this.memoryScope, this.remember() ? login.trim() : null);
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
