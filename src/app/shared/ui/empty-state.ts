import { Component, input } from '@angular/core';

import { IconComponent, IconName } from '../components/icon/icon.component';

/**
 * Compact "nothing here" block: icon, one-line explanation and an optional
 * action (projected), e.g.
 *   <app-empty-state icon="calendar" title="No arrivals today">
 *     <a appButton variant="secondary" routerLink="/bookings/new">Create booking</a>
 *   </app-empty-state>
 */
@Component({
  selector: 'app-empty-state',
  imports: [IconComponent],
  template: `
    <span class="icon" aria-hidden="true"><app-icon [name]="icon()" /></span>
    <div class="text">
      <strong>{{ title() }}</strong>
      @if (message()) { <span>{{ message() }}</span> }
    </div>
    <div class="action"><ng-content /></div>
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-4);
      border-radius: var(--radius-card);
      background: var(--surface-muted);
    }
    .icon {
      display: grid;
      place-items: center;
      width: 2.25rem;
      height: 2.25rem;
      border-radius: var(--radius-pill);
      background: var(--surface);
      color: var(--text-secondary);
    }
    .text {
      flex: 1;
      display: grid;
      min-width: 12rem;
      font-size: var(--text-sm);
      span { color: var(--text-secondary); }
    }
    .action:empty { display: none; }
  `,
  host: { role: 'status' },
})
export class EmptyState {
  readonly icon = input<IconName>('inbox');
  readonly title = input.required<string>();
  readonly message = input<string | null>(null);
}
