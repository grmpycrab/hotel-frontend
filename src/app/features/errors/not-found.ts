import { ChangeDetectionStrategy, Component } from '@angular/core';

import { ErrorPageComponent } from '../../shared/components/error-page/error-page.component';

/** 404: wildcard route. */
@Component({
  selector: 'app-not-found',
  imports: [ErrorPageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-error-page
      code="404"
      title="This room doesn't exist"
      message="The page you asked for isn't on any floor of this hotel. Check the address, or head back to the lobby."
      ctaLabel="Back to the lobby"
    >
      <!-- bellhop with an empty luggage cart -->
      <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="22" cy="14" r="5" />
        <path d="M17 11h10M22 19v16M22 24l-7 6M22 24l8 4h10M22 35l-5 12M22 35l5 12" />
        <path d="M40 22v20h14M40 42l-2 6M54 42v6" />
        <circle cx="38" cy="52" r="2.5" /><circle cx="54" cy="52" r="2.5" />
      </svg>
    </app-error-page>
  `,
})
export class NotFound {}
