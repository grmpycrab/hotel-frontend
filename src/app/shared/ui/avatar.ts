import { displayName } from '../pipes/display-name.pipe';
import { Component, computed, input, signal } from '@angular/core';

/** staff role -> its tint (same as the role pill) */
const ROLE_TINT: Record<string, string> = {
  hotel_admin: 'admin',
  front_desk: 'desk',
  accounting: 'accounting',
  super_admin: 'super',
};

/**
 * Photo, or initials on a tinted background when there is no photo (or it
 * fails to load). Staff (with `role`) get their role's tint; everyone else
 * one of six soft tints picked from the name, so lists are easier to scan.
 */
@Component({
  selector: 'app-avatar',
  template: `
    @if (src() && !failed()) {
      <img [src]="src()" alt="" (error)="failed.set(true)" />
    } @else {
      <span aria-hidden="true">{{ initials() }}</span>
    }
  `,
  styles: `
    :host {
      display: inline-grid;
      place-items: center;
      flex: none;
      width: var(--avatar-size, 2.25rem);
      height: var(--avatar-size, 2.25rem);
      border-radius: var(--radius-pill);
      overflow: hidden;
      background: var(--avatar-bg);
      color: var(--avatar-fg);
      font-size: var(--text-xs);
      font-weight: var(--weight-strong);
    }
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  `,
  host: {
    role: 'img',
    '[attr.aria-label]': 'label()',
    '[style.--avatar-bg]': "'var(--' + tint() + '-bg)'",
    '[style.--avatar-fg]': "'var(--' + tint() + '-fg)'",
  },
})
export class Avatar {
  readonly name = input.required<string>();
  readonly src = input<string | null>(null);
  /** staff role: use the role tint instead of the name tint */
  readonly role = input<string | null>(null);

  protected readonly tint = computed(() => {
    const role = ROLE_TINT[this.role() ?? ''];
    return role ? `role-${role}` : `tint-${nameTint(this.name())}`;
  });
  protected readonly failed = signal(false);

  protected readonly label = computed(() => displayName(this.name()));

  protected readonly initials = computed(() =>
    this.label()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('') || '?',
  );
}

/** 1..6, stable for a name (case and spacing ignored) */
export function nameTint(name: string): number {
  let h = 0;
  for (const ch of name.trim().toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (h % 6) + 1;
}
