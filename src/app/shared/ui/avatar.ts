import { Component, computed, input, signal } from '@angular/core';

/** Photo, or initials on a tinted background when there is no photo (or it fails to load). */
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
      background: var(--primary-soft);
      color: var(--primary-text);
      font-size: var(--text-xs);
      font-weight: var(--weight-strong);
    }
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  `,
  host: { role: 'img', '[attr.aria-label]': 'name()' },
})
export class Avatar {
  readonly name = input.required<string>();
  readonly src = input<string | null>(null);
  protected readonly failed = signal(false);

  protected readonly initials = computed(() =>
    this.name()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('') || '?',
  );
}
