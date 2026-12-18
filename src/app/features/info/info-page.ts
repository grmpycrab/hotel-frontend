import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

/**
 * Placeholder for the sign-in page's help and legal links (/help,
 * /privacy, /terms) until their content is written. Heading and text come
 * from the route's data.
 */
@Component({
  selector: 'app-info-page',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="info">
      <h1>{{ data['heading'] }}</h1>
      <p>{{ data['text'] }}</p>
      <a routerLink="/login">Back to sign in</a>
    </main>
  `,
  styles: `
    .info {
      max-width: 40rem;
      margin: 0 auto;
      padding: var(--space-6) var(--space-4);
    }
    p {
      color: var(--text-secondary);
    }
    a {
      color: var(--primary-text);
      font-weight: var(--weight-strong);
    }
  `,
})
export class InfoPage {
  protected readonly data = inject(ActivatedRoute).snapshot.data;
}
