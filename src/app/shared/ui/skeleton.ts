import { Component, computed, input } from '@angular/core';

/**
 * Loading placeholder shaped like the content it stands in for.
 *   <app-skeleton variant="rows" [count]="5" />   table rows
 *   <app-skeleton variant="cards" [count]="4" />  KPI/card row
 *   <app-skeleton variant="text" [count]="3" />   paragraph lines
 */
@Component({
  selector: 'app-skeleton',
  template: `
    @for (i of items(); track i) {
      @switch (variant()) {
        @case ('cards') {
          <div class="card"><span class="bone w40"></span><span class="bone w25 tall"></span><span class="bone w60"></span></div>
        }
        @case ('rows') {
          <div class="row"><span class="bone circle"></span><span class="bone w40"></span><span class="bone w25"></span><span class="bone w15"></span></div>
        }
        @default {
          <span class="bone" [class.w60]="i === items().length - 1"></span>
        }
      }
    }
  `,
  styleUrl: './skeleton.scss',
  host: { 'aria-busy': 'true', 'aria-label': 'Loading', role: 'status', '[class]': 'variant()' },
})
export class Skeleton {
  readonly variant = input<'rows' | 'cards' | 'text'>('text');
  readonly count = input(3);
  protected readonly items = computed(() => Array.from({ length: this.count() }, (_, i) => i));
}
