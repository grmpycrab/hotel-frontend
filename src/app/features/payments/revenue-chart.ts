import { DatePipe } from '@angular/common';
import { Component, computed, input, signal, inject } from '@angular/core';

import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { TenantService } from '../../core/services/tenant.service';

export interface DayTotal {
  /** 'YYYY-MM-DD' */
  date: string;
  /** net received that day (refunds subtracted); can be negative */
  net: number;
}

const W = 600;
const H = 140;
const PAD_TOP = 8;
const PAD_BOTTOM = 18;

/**
 * Small net-revenue bar chart, one bar per day. One series, so no legend;
 * hover or focus a bar for its value; a visually hidden table carries the
 * same numbers for screen readers.
 * `loading` keeps the chart's box and axis line (with bones for the dates),
 * so the bars arrive without moving anything.
 */
@Component({
  selector: 'app-revenue-chart',
  imports: [DatePipe, MoneyPipe],
  template: `
    <figure>
      <svg [attr.viewBox]="'0 0 ' + w + ' ' + h" preserveAspectRatio="none" aria-hidden="true">
        <line class="base" x1="0" [attr.x2]="w" [attr.y1]="zero()" [attr.y2]="zero()" />
        @for (b of bars(); track b.day.date; let i = $index) {
          <rect class="hit" [attr.x]="b.x - b.gap / 2" y="0" [attr.width]="b.width + b.gap" [attr.height]="h - pad" (mouseenter)="active.set(i)" (mouseleave)="active.set(null)" />
          <path class="bar" [class.neg]="b.day.net < 0" [class.on]="active() === i" [attr.d]="b.path" />
        }
      </svg>
      <div class="axis" aria-hidden="true">
        @if (loading()) {
          <span><span class="app-bone" style="--w: 3rem"></span></span>
          <span><span class="app-bone" style="--w: 3rem"></span></span>
        } @else {
          <span>{{ days()[0]?.date | date: 'MMM d' }}</span>
          <span>{{ days()[days().length - 1]?.date | date: 'MMM d' }}</span>
        }
      </div>
      @if (active() !== null && bars()[active()!]; as b) {
        <div class="tip" role="presentation" [style.left.%]="((b.x + b.width / 2) / w) * 100">
          <strong>{{ b.day.net | money: currency() }}</strong>
          <span>{{ b.day.date | date: 'EEE, MMM d' }}</span>
        </div>
      }
      <table class="visually-hidden">
        <caption>{{ caption() }}</caption>
        <thead><tr><th scope="col">Day</th><th scope="col">Net received</th></tr></thead>
        <tbody>
          @for (d of days(); track d.date) {
            <tr><td>{{ d.date | date: 'mediumDate' }}</td><td>{{ d.net | money: currency() }}</td></tr>
          }
        </tbody>
      </table>
    </figure>
  `,
  styles: `
    figure { position: relative; margin: 0; }
    svg { display: block; width: 100%; height: 9rem; overflow: visible; }
    .base { stroke: var(--border-strong); stroke-width: 1; vector-effect: non-scaling-stroke; }
    .bar { fill: var(--primary); transition: opacity var(--dur-fast) var(--ease-in-out); }
    .bar.neg { fill: var(--danger-text); }
    svg:has(.on) .bar:not(.on) { opacity: 0.45; }
    .hit { fill: transparent; }
    .axis { display: flex; justify-content: space-between; color: var(--text-secondary); font-size: var(--text-xs); }
    .tip {
      position: absolute; top: 0; transform: translate(-50%, -110%);
      display: flex; flex-direction: column; padding: var(--space-1) var(--space-2);
      border: 1px solid var(--border); border-radius: var(--radius-control);
      background: var(--surface); box-shadow: var(--shadow-raised);
      font-size: var(--text-xs); white-space: nowrap; pointer-events: none;
      strong { font-variant-numeric: tabular-nums; }
      span { color: var(--text-secondary); }
    }
  `,
})
export class RevenueChart {
  /** the hotel's currency, passed to the pure money pipe */
  protected readonly currency = inject(TenantService).currency;
  readonly days = input.required<DayTotal[]>();
  readonly loading = input(false);
  readonly caption = input('Net received per day');

  protected readonly w = W;
  protected readonly h = H;
  protected readonly pad = PAD_BOTTOM;
  protected readonly active = signal<number | null>(null);

  private readonly scale = computed(() => {
    const values = this.days().map((d) => d.net);
    const max = Math.max(0, ...values);
    const min = Math.min(0, ...values);
    const span = max - min || 1;
    const plot = H - PAD_TOP - PAD_BOTTOM;
    return { y: (v: number) => PAD_TOP + ((max - v) / span) * plot };
  });

  protected readonly zero = computed(() => this.scale().y(0));

  protected readonly bars = computed(() => {
    const n = Math.max(1, this.days().length);
    const slot = W / n;
    const gap = Math.max(2, Math.min(slot * 0.3, 8));
    const width = slot - gap;
    const zero = this.zero();
    const r = Math.min(4, width / 2);
    return this.days().map((day, i) => {
      const x = i * slot + gap / 2;
      const y = this.scale().y(day.net);
      const height = Math.abs(zero - y);
      // rounded data end, square at the baseline
      const path =
        height < 0.5
          ? ''
          : day.net >= 0
            ? `M${x},${zero}V${y + r}Q${x},${y} ${x + r},${y}H${x + width - r}Q${x + width},${y} ${x + width},${y + r}V${zero}Z`
            : `M${x},${zero}V${y - r}Q${x},${y} ${x + r},${y}H${x + width - r}Q${x + width},${y} ${x + width},${y - r}V${zero}Z`;
      return { day, x, width, gap, path };
    });
  });
}
