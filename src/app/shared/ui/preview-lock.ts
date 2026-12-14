import { computed, Directive, ElementRef, inject } from '@angular/core';

import { AuthService } from '../../core/services/auth.service';

export const PREVIEW_LOCK_REASON = 'Read-only preview: switch back to Super admin to make changes.';

/**
 * Put on any control that changes data. While a super admin is previewing
 * another role (read-only), the control stays visible but is disabled, with
 * the reason shown on hover and keyboard focus. The API refuses these
 * requests anyway; this only explains it up front.
 *   <button appButton appPreviewLock (click)="save()">Save</button>
 */
@Directive({
  selector: '[appPreviewLock]',
  host: {
    '[class.preview-locked]': 'locked()',
    '[attr.aria-disabled]': 'locked() || null',
    '[attr.data-lock-reason]': 'locked() ? reason : null',
    '[attr.aria-description]': 'locked() ? reason : null',
  },
})
export class PreviewLock {
  protected readonly reason = PREVIEW_LOCK_REASON;
  private readonly auth = inject(AuthService);
  readonly locked = computed(() => !!this.auth.user()?.previewing);

  constructor() {
    // Capture runs before the element's own (click) handlers, and cancelling
    // the click also stops a submit button from submitting its form.
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement.addEventListener(
      'click',
      (event) => {
        if (this.locked()) {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
      },
      { capture: true },
    );
  }
}
