import { ChangeDetectionStrategy, Component } from '@angular/core';

import { ErrorPageComponent } from '../../shared/components/error-page/error-page.component';

/** 500: shown when the API fails unexpectedly (5xx or unreachable). */
@Component({
  selector: 'app-server-error',
  imports: [ErrorPageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-error-page
      code="500"
      title="Housekeeping is on it"
      message="Something went wrong on our side. Please try again in a moment."
      ctaLabel="Try again from the lobby"
    >
      <!-- mop and bucket -->
      <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M44 6 30 40M24 40h12l4 10H20z" />
        <path d="M8 34h16l-2 22H10zM6 34h20" />
      </svg>
    </app-error-page>
  `,
})
export class ServerError {}
