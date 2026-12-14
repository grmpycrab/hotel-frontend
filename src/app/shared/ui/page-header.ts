import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

export interface Crumb {
  label: string;
  link?: string;
}

/**
 * Same header on every page: breadcrumb and title on the left, the page's
 * main action(s) projected on the right.
 *   <app-page-header title="Bookings" [crumbs]="[{ label: 'Front desk' }]">
 *     <a appButton routerLink="/bookings/new">New booking</a>
 *   </app-page-header>
 */
@Component({
  selector: 'app-page-header',
  imports: [RouterLink],
  template: `
    <div class="titles">
      @if (crumbs().length) {
        <nav aria-label="Breadcrumb">
          <ol>
            @for (c of crumbs(); track c.label) {
              <li>
                @if (c.link) { <a [routerLink]="c.link">{{ c.label }}</a> } @else { {{ c.label }} }
              </li>
            }
          </ol>
        </nav>
      }
      <h1>{{ title() }}</h1>
      @if (subtitle()) { <p>{{ subtitle() }}</p> }
    </div>
    <div class="actions"><ng-content /></div>
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: var(--space-4);
      margin-bottom: var(--space-5);
    }
    h1 {
      margin: 0;
      font-size: var(--text-xl);
      font-weight: var(--weight-strong);
    }
    p {
      margin: var(--space-1) 0 0;
      color: var(--text-secondary);
      font-size: var(--text-sm);
    }
    ol {
      display: flex;
      gap: var(--space-2);
      margin: 0 0 var(--space-1);
      padding: 0;
      list-style: none;
      font-size: var(--text-sm);
      color: var(--text-muted);
    }
    li + li::before {
      content: '/';
      margin-right: var(--space-2);
    }
    a { color: var(--text-secondary); }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    .actions:empty { display: none; }
  `,
})
export class PageHeader {
  readonly title = input.required<string>();
  readonly subtitle = input<string | null>(null);
  readonly crumbs = input<Crumb[]>([]);
}
