import { ChangeDetectionStrategy, Component } from '@angular/core';

import { ErrorPageComponent } from '../../shared/components/error-page/error-page.component';

/** 403: shown when the signed-in role may not open a screen or call an API. */
@Component({
  selector: 'app-forbidden',
  imports: [ErrorPageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-error-page
      code="403"
      title="This room is locked"
      message="Your account doesn't have the key for this area. Ask your hotel administrator if you think you should have access."
      ctaLabel="Back to the lobby"
    >
      <!-- door with a padlock -->
      <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M14 58V8h30v50M8 58h44" />
        <rect x="32" y="30" width="20" height="16" rx="3" />
        <path d="M36 30v-5a6 6 0 0 1 12 0v5M42 36v4" />
      </svg>
    </app-error-page>
  `,
})
export class Forbidden {}
