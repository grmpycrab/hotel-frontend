import { Component, computed, input } from '@angular/core';

import { RatingSummary as Summary, ReviewCategory } from '../../core/models/api.models';
import { StarDisplay } from './star-rating';

export const CATEGORY_LABEL: Record<ReviewCategory, string> = {
  cleanliness: 'Cleanliness',
  room_comfort: 'Room comfort',
  staff_service: 'Staff & service',
  value_for_money: 'Value for money',
};

/** Big average, count, 5→1 distribution bars and the four category averages. */
@Component({
  selector: 'app-rating-summary',
  imports: [StarDisplay],
  template: `
    @let s = summary();
    <div class="summary">
      <div class="headline">
        @if (s.rating_count > 0) {
          <p class="big">{{ average() }}</p>
          <p class="out-of">out of 5</p>
        }
        <app-star-display [average]="s.rating_avg" [count]="s.rating_count" />
      </div>

      @if (s.rating_count > 0) {
        <ul class="bars" aria-label="Reviews per star rating">
          @for (row of distribution(); track row.stars) {
            <li>
              <span class="key">{{ row.stars }}★</span>
              <span class="track" aria-hidden="true"><span class="fill" [style.width.%]="row.percent"></span></span>
              <span class="n">{{ row.count }}<span class="sr-only"> {{ row.count === 1 ? 'review' : 'reviews' }} with {{ row.stars }} stars</span></span>
            </li>
          }
        </ul>

        <ul class="bars categories" aria-label="Category averages">
          @for (c of categories(); track c.key) {
            <li>
              <span class="key">{{ c.label }}</span>
              <span class="track" aria-hidden="true"><span class="fill" [style.width.%]="c.percent"></span></span>
              <span class="n">{{ c.value ?? '—' }}</span>
            </li>
          }
        </ul>
      }
    </div>
  `,
  styles: `
    .summary {
      display: grid;
      grid-template-columns: minmax(8rem, auto) 1fr 1fr;
      gap: var(--space-5);
      align-items: start;
    }
    @container (max-width: 640px) {
      .summary {
        grid-template-columns: 1fr;
      }
    }
    :host {
      display: block;
      container-type: inline-size;
    }
    .headline p {
      margin: 0;
    }
    .big {
      font-size: var(--text-display);
      font-weight: var(--weight-strong);
      line-height: 1;
    }
    .out-of {
      color: var(--text-secondary);
      font-size: var(--text-sm);
      margin-bottom: var(--space-2) !important;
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
      border-radius: inherit;
      background: var(--warning);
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
  readonly summary = input.required<Summary>();

  protected readonly average = computed(() => Number(this.summary().rating_avg ?? 0).toFixed(1));

  protected readonly distribution = computed(() => {
    const s = this.summary();
    return [5, 4, 3, 2, 1].map((stars) => {
      const count = Number(s.distribution[String(stars)] ?? 0);
      return { stars, count, percent: s.rating_count ? (count / s.rating_count) * 100 : 0 };
    });
  });

  protected readonly categories = computed(() =>
    (Object.keys(CATEGORY_LABEL) as ReviewCategory[]).map((key) => {
      const raw = this.summary().categories[key];
      const value = raw === null || raw === undefined ? null : Number(raw).toFixed(1);
      return { key, label: CATEGORY_LABEL[key], value, percent: value === null ? 0 : (Number(value) / 5) * 100 };
    }),
  );
}
