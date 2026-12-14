import { Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from '../../../core/services/auth.service';
import { apiErrorMessage } from '../../../core/utils/api-error';
import { IconComponent } from '../../../shared/components/icon/icon.component';

/** New password must match its confirmation and differ from the current one. */
function passwordRules(group: AbstractControl): ValidationErrors | null {
  const { current, next, confirm } = group.value as Record<string, string>;
  if (confirm && next !== confirm) {
    return { mismatch: true };
  }
  return next && next === current ? { unchanged: true } : null;
}

/**
 * Change password. New and reset staff accounts are sent here after sign-in
 * (must_change_password) and cannot open any other screen until done.
 */
@Component({
  selector: 'app-change-password',
  imports: [ReactiveFormsModule, RouterLink, IconComponent],
  templateUrl: './change-password.html',
  styleUrl: '../login/login.scss',
})
export class ChangePassword {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      current: ['', Validators.required],
      next: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
      confirm: ['', Validators.required],
    },
    { validators: passwordRules },
  );

  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly showPassword = signal(false);

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.submitting.set(true);
    this.error.set(null);
    const { current, next } = this.form.getRawValue();

    this.auth.changePassword(current, next).subscribe({
      next: () => void this.router.navigateByUrl('/'),
      error: (err: unknown) => {
        this.submitting.set(false);
        this.error.set(apiErrorMessage(err, 'Could not change the password. Please try again.'));
      },
    });
  }

  protected signOut(): void {
    this.auth.logout({ redirect: true });
  }
}
