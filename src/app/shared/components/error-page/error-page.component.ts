import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * Generic full-page error message (404/403/500 screens share it).
 * The illustration slot is projected content, so each page brings its own.
 */
@Component({
  selector: 'app-error-page',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="error-page" role="alert" aria-live="polite">
      <div class="art" aria-hidden="true"><ng-content /></div>
      <p class="code">{{ code() }}</p>
      <h2>{{ title() }}</h2>
      <p class="message">{{ message() }}</p>
      <a class="cta" [routerLink]="ctaLink()">{{ ctaLabel() }}</a>
    </section>
  `,
  styleUrl: './error-page.component.scss',
})
export class ErrorPageComponent {
  readonly code = input.required<string>();
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly ctaLabel = input('Back to start');
  readonly ctaLink = input<string>('/');
}
