import { Component, computed, inject, OnInit, signal } from '@angular/core';

import { PreviewOptions } from '../../../core/models/api.models';
import { AuthService } from '../../../core/services/auth.service';
import { apiErrorMessage } from '../../../core/utils/api-error';
import { IconComponent } from '../icon/icon.component';

const ROLE_LABELS: Record<string, string> = {
  hotel_admin: 'Hotel admin',
  front_desk: 'Front desk',
  accounting: 'Accounting',
  guest: 'Guest',
};

/**
 * super_admin "View as" picker (top bar). Switches the session to a
 * read-only preview of another role at one hotel, or back to super admin.
 * Rendered only for users with can_preview.
 */
@Component({
  selector: 'app-role-switcher',
  imports: [IconComponent],
  templateUrl: './role-switcher.html',
  styleUrl: './role-switcher.scss',
})
export class RoleSwitcher implements OnInit {
  private readonly auth = inject(AuthService);

  protected readonly options = signal<PreviewOptions | null>(null);
  protected readonly switching = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly labels = ROLE_LABELS;

  protected readonly previewing = computed(() => this.auth.user()?.previewing ?? null);
  /** <select> value: 'super_admin' or 'role@hotelId' */
  protected readonly current = computed(() => {
    const p = this.previewing();
    return p ? `${p.role}@${p.hotel_id}` : 'super_admin';
  });

  ngOnInit(): void {
    this.auth.previewOptions().subscribe({
      next: (options) => this.options.set(options),
      error: (err: unknown) => this.error.set(apiErrorMessage(err, 'Role preview unavailable')),
    });
  }

  protected choose(value: string): void {
    const [role, hotelId] = value.split('@');
    this.switching.set(true);
    this.error.set(null);

    this.auth.viewAs(role as Parameters<AuthService['viewAs']>[0], hotelId ? Number(hotelId) : undefined).subscribe({
      // Full reload: every screen re-reads the role it now runs as.
      next: () => window.location.assign('/'),
      error: (err: unknown) => {
        this.switching.set(false);
        this.error.set(apiErrorMessage(err, 'Could not switch role'));
      },
    });
  }
}
