import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { IconComponent, IconName } from '../components/icon/icon.component';
import { CountUpDirective } from '../directives/count-up.directive';

export interface KpiTrend {
  /** direction and size of the change: only its sign is shown (arrow, colour) */
  percent: number;
  /** the change in plain words, e.g. "Up from 3% on recent nights" */
  text: string;
  /** whether a rise is good (green) or bad (red); default: rise is good */
  riseIsGood?: boolean;
}

/**
 * Number card with context: label, counting-up value, detail line, and
 * optionally a trend, a sparkline (inline SVG) or a progress bar.
 * With `link` the whole card is a link and lifts on hover.
 */
@Component({
  selector: 'app-kpi-card',
  imports: [NgTemplateOutlet, RouterLink, IconComponent, CountUpDirective],
  template: `
    @if (link()) {
      <a class="card" [routerLink]="link()" [queryParams]="linkParams()" [class.alert]="alert()" [attr.data-tone]="tone()"><ng-container *ngTemplateOutlet="body" /></a>
    } @else {
      <div class="card" [class.alert]="alert()" [attr.data-tone]="tone()"><ng-container *ngTemplateOutlet="body" /></div>
    }
    <ng-template #body>
      <span class="head">
        <span class="label">{{ label() }}</span>
        @if (icon()) { <span class="icon" aria-hidden="true"><app-icon [name]="icon()!" /></span> }
      </span>
      <span class="value-row">
        <strong class="value" [class.zero]="value() === 0 && !alert()" [appCountUp]="value()" [countUpFormat]="format()"></strong>
        @if (sparkPath()) {
          <svg class="spark" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">
            <path [attr.d]="sparkPath()" />
          </svg>
        }
      </span>
      @if (trend(); as t) {
        <span class="trend" [class.good]="trendGood()" [class.bad]="!trendGood() && t.percent !== 0">
          <span aria-hidden="true">{{ t.percent > 0 ? '▲' : t.percent < 0 ? '▼' : '•' }}</span>
          {{ t.text }}
        </span>
      }
      @if (detail()) { <span class="detail">{{ detail() }}</span> }
      @if (progress() !== null) {
        <span class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100"
              [attr.aria-valuenow]="progressPercent()" [attr.aria-label]="label()">
          <span [style.width.%]="progressPercent()"></span>
        </span>
      }
    </ng-template>
  `,
  styleUrl: './kpi-card.scss',
})
export class KpiCard {
  readonly label = input.required<string>();
  readonly value = input.required<number>();
  readonly format = input<(n: number) => string>((n) => String(Math.round(n)));
  readonly detail = input<string | null>(null);
  readonly icon = input<IconName | null>(null);
  readonly link = input<string | null>(null);
  /** query params for the link, e.g. { chip: 'pending' } */
  readonly linkParams = input<Record<string, string> | null>(null);
  /** highlights the card in the warning colour (something needs the user) */
  readonly alert = input(false);
  /** 'rating': the icon is the gold rating star */
  readonly tone = input<'default' | 'rating'>('default');
  readonly trend = input<KpiTrend | null>(null);
  /** values for a small line chart, oldest first */
  readonly sparkline = input<number[] | null>(null);
  /** 0..1 */
  readonly progress = input<number | null>(null);

  protected readonly progressPercent = computed(() => Math.round(Math.min(1, Math.max(0, this.progress() ?? 0)) * 100));
  protected readonly trendGood = computed(() => {
    const t = this.trend();
    if (!t || t.percent === 0) return false;
    return (t.percent > 0) === (t.riseIsGood ?? true);
  });
  protected readonly sparkPath = computed(() => sparkPath(this.sparkline()));
}

/** SVG path over a 100x32 box (2px padding top/bottom). */
export function sparkPath(values: number[] | null): string | null {
  if (!values || values.length < 2) return null;
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  return values
    .map((v, i) => `${i ? 'L' : 'M'}${((i / (values.length - 1)) * 100).toFixed(1)},${(30 - ((v - min) / span) * 28).toFixed(1)}`)
    .join(' ');
}
