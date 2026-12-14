import { Component, ElementRef, inject, input } from '@angular/core';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

/**
 * Button styles on a native <button> or <a>, so keyboard, forms and links
 * keep working natively.
 *   <button appButton variant="danger" [loading]="saving()">Cancel booking</button>
 * While loading it shows a spinner, is disabled and reports aria-busy.
 */
@Component({
  selector: 'button[appButton], a[appButton]',
  template: `
    @if (loading()) {
      <span class="spinner" aria-hidden="true"></span>
    }
    <span class="label"><ng-content /></span>
  `,
  styleUrl: './button.scss',
  host: {
    '[class]': "'btn btn--' + variant() + (size() === 'sm' ? ' btn--sm' : '')",
    '[class.is-loading]': 'loading()',
    '[attr.aria-busy]': 'loading() || null',
    '[attr.disabled]': "(loading() || disabled()) && !isLink ? '' : null",
    '[attr.aria-disabled]': '(loading() || disabled()) || null',
    '[attr.tabindex]': "(loading() || disabled()) && isLink ? -1 : null",
  },
})
export class Button {
  readonly variant = input<ButtonVariant>('primary');
  readonly size = input<'md' | 'sm'>('md');
  readonly loading = input(false);
  readonly disabled = input(false);

  /** set from the host element name at construction */
  protected readonly isLink: boolean;

  constructor() {
    this.isLink = (inject(ElementRef).nativeElement as HTMLElement).tagName === 'A';
  }
}

