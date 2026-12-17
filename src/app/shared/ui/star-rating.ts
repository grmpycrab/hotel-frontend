import { booleanAttribute, Component, computed, input, model } from '@angular/core';

import { IconComponent } from '../components/icon/icon.component';

const STARS = [1, 2, 3, 4, 5] as const;

/**
 * 1–5 star input, a radio group: Tab reaches it, arrow keys change the
 * value, each star has its own label ("3 stars"). Tapping works on touch.
 *   <app-star-input label="Overall" [(value)]="form.overall" />
 * value is null until chosen; with `clearable`, choosing the current star
 * again clears it (optional categories).
 */
@Component({
  selector: 'app-star-input',
  imports: [IconComponent],
  template: `
    <div class="stars" role="radiogroup" [attr.aria-label]="label()" [attr.aria-required]="required() || null" [attr.aria-invalid]="invalid() || null">
      @for (n of stars; track n) {
        <button
          type="button"
          role="radio"
          class="star"
          [class.on]="(value() ?? 0) >= n"
          [attr.aria-checked]="value() === n"
          [attr.aria-label]="n + (n === 1 ? ' star' : ' stars')"
          [tabindex]="n === (value() ?? 1) ? 0 : -1"
          [disabled]="disabled()"
          (click)="choose(n)"
          (keydown)="onKey($event)"
        >
          <app-icon name="star" />
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: inline-block;
    }
    .stars {
      display: inline-flex;
      gap: 2px;
    }
    .star {
      display: inline-grid;
      place-items: center;
      /* 44px hit area on touch, compact on desktop */
      min-width: 2.25rem;
      min-height: 2.25rem;
      padding: 0;
      border: none;
      border-radius: var(--radius-control);
      background: none;
      color: var(--border-strong);
      font-size: var(--star-size, 1.5rem);
      cursor: pointer;
      transition: color var(--dur-fast) var(--ease-in-out), transform var(--dur-fast) var(--ease-in-out);
    }
    .star.on {
      color: var(--rating);
    }
    .star.on ::ng-deep svg {
      fill: currentColor;
    }
    .star:hover:not(:disabled) {
      transform: scale(1.12);
    }
    .star:focus-visible {
      outline: 2px solid var(--primary);
      outline-offset: 1px;
    }
    .star:disabled {
      cursor: default;
    }
    @media (pointer: coarse) {
      .star {
        min-width: 2.75rem;
        min-height: 2.75rem;
      }
    }
  `,
})
export class StarInput {
  readonly label = input.required<string>();
  readonly value = model<number | null>(null);
  readonly required = input(false, { transform: booleanAttribute });
  readonly clearable = input(false, { transform: booleanAttribute });
  readonly invalid = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });

  protected readonly stars = STARS;

  protected choose(n: number): void {
    this.value.set(this.clearable() && this.value() === n ? null : n);
  }

  protected onKey(event: KeyboardEvent): void {
    const current = this.value() ?? 0;
    let next: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = Math.min(5, current + 1);
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = Math.max(1, current - 1);
    else if (event.key === 'Home') next = 1;
    else if (event.key === 'End') next = 5;
    if (next === null) return;
    event.preventDefault();
    this.value.set(next);
    // move focus with the value (roving tabindex)
    const group = (event.currentTarget as HTMLElement).parentElement;
    queueMicrotask(() => (group?.children[next - 1] as HTMLElement | undefined)?.focus());
  }
}

/**
 * Read-only rating: "★ 4.6 (38)". With no reviews it says `emptyLabel`
 * ("No reviews yet") rather than showing zero stars.
 */
@Component({
  selector: 'app-star-display',
  imports: [IconComponent],
  template: `
    @if (count() > 0 && numeric() !== null) {
      <span class="rating" [attr.aria-label]="'Rated ' + text() + ' out of 5 from ' + count() + (count() === 1 ? ' review' : ' reviews')">
        <app-icon name="star" class="star" /><strong>{{ text() }}</strong><span class="count">({{ count() }})</span>
      </span>
    } @else {
      <span class="none">{{ emptyLabel() }}</span>
    }
  `,
  styles: `
    /* baseline, not centre: next to a name or heading, the number sits on
       the heading's baseline; only the star centres on the text */
    .rating {
      display: inline-flex;
      align-items: baseline;
      gap: 0.25em;
      white-space: nowrap;
    }
    .star {
      align-self: center;
      color: var(--rating);
    }
    .star ::ng-deep svg {
      fill: currentColor;
    }
    .count,
    .none {
      color: var(--text-secondary);
      font: var(--type-meta);
    }
  `,
})
export class StarDisplay {
  readonly average = input<string | number | null | undefined>(null);
  readonly count = input<number>(0);
  /** Shown instead of stars when there are no reviews. */
  readonly emptyLabel = input('No reviews yet');

  protected readonly numeric = computed(() => {
    const n = Number(this.average());
    return this.average() === null || this.average() === undefined || Number.isNaN(n) ? null : n;
  });
  protected readonly text = computed(() => (this.numeric() ?? 0).toFixed(1));
}

/** Fixed row of stars for one review's score (decorative; the score is in the label). */
@Component({
  selector: 'app-stars',
  imports: [IconComponent],
  template: `
    <span class="stars" role="img" [attr.aria-label]="value() + ' out of 5 stars'">
      @for (n of stars; track n) {
        <app-icon name="star" [class.on]="value() >= n" />
      }
    </span>
  `,
  styles: `
    .stars {
      display: inline-flex;
      gap: 1px;
      color: var(--border-strong);
    }
    .on {
      color: var(--rating);
    }
    .on ::ng-deep svg {
      fill: currentColor;
    }
  `,
})
export class Stars {
  readonly value = input.required<number>();
  protected readonly stars = STARS;
}
