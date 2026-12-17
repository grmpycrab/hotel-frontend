import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { TenantService } from '../../core/services/tenant.service';

export interface Crumb {
  label: string;
  link?: string;
}

/**
 * Same header on every page: breadcrumb and title on the left, the page's
 * main action(s) projected on the right. Every page has a subtitle: the
 * subtitle input, or a projected <p subtitle> when it needs links.
 * On phones (no sidebar to show it) the hotel name sits under the title,
 * so staff always know which hotel they are in.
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
      <!-- the hotel's line is kept for its staff while the hotel loads -->
      @if (isStaff()) { <p class="hotel">{{ hotelName() ?? '\u00a0' }}</p> }
      <!-- a bound subtitle keeps its line while it is null (loading), so the
           header doesn't grow when it arrives -->
      @if (subtitle() !== undefined) { <p>{{ subtitle() ?? '\u00a0' }}</p> }
      <ng-content select="[subtitle]" />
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
    /* page title role; the subtitle is body text in the secondary colour,
       4px under the title */
    h1 {
      margin: 0;
      font: var(--type-page-title);
    }
    p,
    :host ::ng-deep [subtitle] {
      margin: var(--space-1) 0 0;
      color: var(--text-secondary);
      font: var(--type-body);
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
    .hotel {
      display: none;
      margin: 0;
      color: var(--text-muted);
      font: var(--type-label);
    }
    @media (max-width: 767px) {
      .hotel { display: block; }
      /* phones: the top bar's back arrow replaces the breadcrumb */
      nav { display: none; }
    }
  `,
})
export class PageHeader {
  readonly title = input.required<string>();
  /** undefined: no subtitle; null: still loading (its line is kept) */
  readonly subtitle = input<string | null | undefined>(undefined);
  readonly crumbs = input<Crumb[]>([]);

  private readonly tenant = inject(TenantService);
  private readonly auth = inject(AuthService);
  /** staff of one hotel (guests see the hotel elsewhere; super admin has none) */
  protected readonly isStaff = computed(() => this.auth.hasRole('hotel_admin', 'front_desk', 'accounting'));
  protected readonly hotelName = computed(() => (this.isStaff() ? (this.tenant.hotel()?.name ?? null) : null));
}
