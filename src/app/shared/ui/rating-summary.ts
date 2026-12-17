import { Component, computed, input, signal } from '@angular/core';

import { RatingSummary as Summary, ReviewCategory } from '../../core/models/api.models';
import { StarDisplay, Stars } from './star-rating';

export const CATEGORY_LABEL: Record<ReviewCategory, string> = {
  cleanliness: 'Cleanliness',
  room_comfort: 'Room comfort',
  staff_service: 'Staff & service',
  value_for_money: 'Value for money',
};

/**
 * Big average, count, 5→1 distribution bars and the four category averages.
 * `summary` null = loading: the same layout with bones for the numbers, the
 * real labels and empty bar tracks, so the data arrives without a jump.
 */
@Component({
  selector: 'app-rating-summary',
  imports: [StarDisplay, Stars],
  template: `
    @let s = summary();
    @if (!s) {
      <div class="rating-summary" aria-busy="true" aria-label="Loading the rating summary">
        <div class="headline">
          <p class="big t-optical-start"><span class="app-bone" style="--w: 2.5ch"></span><span class="out-of"> / 5</span></p>
          <p class="meta"><span class="app-bone" style="--w: 9rem"></span></p>
          <span class="toggle" aria-hidden="true"><span class="app-bone" style="--w: 7rem"></span></span>
        </div>
        <ul class="bars" aria-hidden="true">
          @for (n of [5, 4, 3, 2, 1]; track n) {
            <li><span class="key">{{ n }}★</span><span class="track"></span><span class="n"><span class="app-bone" style="--w: 1.5ch"></span></span></li>
          }
        </ul>
        <ul class="bars categories" aria-hidden="true">
          @for (c of categoryLabels; track c) {
            <li><span class="key">{{ c }}</span><span class="track"></span><span class="n"><span class="app-bone" style="--w: 2.5ch"></span></span></li>
          }
        </ul>
      </div>
    } @else {
    <div class="rating-summary app-fade-in" [class.open]="open()">
      <!-- the average once: big number, stars, count (no second "★ 3.0") -->
      <div class="headline">
        @if (s.rating_count > 0) {
          <p class="big t-optical-start">{{ average() }}<span class="out-of"> / 5</span></p>
          <p class="meta">
            <app-stars [value]="+average()" />
            <span>{{ s.rating_count }} review{{ s.rating_count === 1 ? '' : 's' }}</span>
          </p>
          <!-- phones: the bars fold away behind this -->
          <button type="button" class="toggle" [attr.aria-expanded]="open()" (click)="open.set(!open())">
            {{ open() ? 'Hide breakdown' : 'Show breakdown' }}
          </button>
        } @else {
          <app-star-display [average]="s.rating_avg" [count]="s.rating_count" />
        }
      </div>

      @if (s.rating_count > 0) {
        <ul class="bars" aria-label="Reviews per star rating">
          @for (row of distribution(); track row.stars) {
            <li>
              <span class="key">{{ row.stars }}★</span>
              <span class="track" aria-hidden="true"><span class="fill" [style.transform]="'scaleX(' + row.percent / 100 + ')'"></span></span>
              <span class="n">{{ row.count }}<span class="sr-only"> {{ row.count === 1 ? 'review' : 'reviews' }} with {{ row.stars }} stars</span></span>
            </li>
          }
        </ul>

        <ul class="bars categories" aria-label="Category averages">
          @for (c of categories(); track c.key) {
            <li>
              <span class="key">{{ c.label }}</span>
              <span class="track" aria-hidden="true"><span class="fill" [style.transform]="'scaleX(' + c.percent / 100 + ')'"></span></span>
              <span class="n">{{ c.value ?? '—' }}</span>
            </li>
          }
        </ul>
      }
    </div>
    }
  `,
  styles: `
    .rating-summary {
      display: grid;
      grid-template-columns: minmax(8rem, auto) 1fr 1fr;
      gap: var(--space-5);
      align-items: start;
    }
    .toggle {
      display: none;
      padding: 0;
      border: none;
      background: none;
      color: var(--primary-text);
      font: inherit;
      font-size: var(--text-sm);
      font-weight: var(--weight-strong);
      cursor: pointer;
    }
    @container (max-width: 640px) {
      .rating-summary {
        grid-template-columns: 1fr;
        gap: var(--space-4);
      }
      /* compact: average and count on one row; bars behind "Show breakdown" */
      .headline {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-1) var(--space-3);
      }
      .big {
        font: var(--type-page-title);
      }
      .toggle {
        display: inline;
        margin-left: auto;
      }
      .rating-summary:not(.open) .bars,
      .rating-summary[aria-busy] .bars {
        display: none;
      }
    }
    :host {
      display: block;
      container-type: inline-size;
    }
    .headline p {
      margin: 0;
    }
    /* the key number role */
    .big {
      font: var(--type-key);
      font-variant-numeric: tabular-nums;
    }
    .out-of {
      color: var(--text-secondary);
      font-size: var(--text-md);
      font-weight: 400;
    }
    .meta {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin-top: var(--space-2) !important;
      color: var(--text-secondary);
      font-size: var(--text-sm);
    }
    .bars {
      display: grid;
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: var(--text-sm);
    }
    .bars li {
      display: grid;
      grid-template-columns: 2.25rem 1fr 2.5rem;
      align-items: center;
      gap: var(--space-2);
    }
    .categories li {
      grid-template-columns: 7.5rem 1fr 2.5rem;
    }
    .key {
      color: var(--text-secondary);
      white-space: nowrap;
    }
    .n {
      text-align: end;
      font-variant-numeric: tabular-nums;
    }
    .track {
      height: 0.5rem;
      border-radius: var(--radius-pill);
      background: var(--surface-muted);
      overflow: hidden;
    }
    .fill {
      display: block;
      height: 100%;
      transform-origin: left;
      border-radius: inherit;
      background: var(--rating);
    }
    .categories .fill {
      background: var(--primary);
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
      white-space: nowrap;
    }
  `,
})
export class RatingSummary {
  /** null while loading */
  readonly summary = input.required<Summary | null>();
  protected readonly categoryLabels = Object.values(CATEGORY_LABEL);
  /** phones: breakdown bars shown */
  protected readonly open = signal(false);

  protected readonly average = computed(() => Number(this.summary()?.rating_avg ?? 0).toFixed(1));

  protected readonly distribution = computed(() => {
    const s = this.summary();
    if (!s) return [];
    return [5, 4, 3, 2, 1].map((stars) => {
      const count = Number(s.distribution[String(stars)] ?? 0);
      return { stars, count, percent: s.rating_count ? (count / s.rating_count) * 100 : 0 };
    });
  });

  protected readonly categories = computed(() =>
    (Object.keys(CATEGORY_LABEL) as ReviewCategory[]).map((key) => {
      const raw = this.summary()?.categories[key];
      const value = raw === null || raw === undefined ? null : Number(raw).toFixed(1);
      return { key, label: CATEGORY_LABEL[key], value, percent: value === null ? 0 : (Number(value) / 5) * 100 };
    }),
  );
}
