import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { BRAND } from '../../core/config/brand';
import { WORDMARK } from '../brand/brand-geometry';
import { BrandGlyphSvg } from '../brand/brand-glyph';

/**
 * The Innora wordmark, drawn inline: navy + indigo dot on light, white +
 * light indigo on dark (--brand-ink, --brand-dot). `height` in px (or
 * null and a CSS height); the width follows. It carries the product name for screen readers unless
 * `decorative` (when visible text next to it already says it).
 */
@Component({
  selector: 'app-wordmark',
  imports: [BrandGlyphSvg],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.role]': 'decorative() ? null : "img"',
    '[attr.aria-label]': 'decorative() ? null : name',
    '[attr.aria-hidden]': 'decorative() ? "true" : null',
    '[style.height.px]': 'height()',
  },
  template: `<svg [appBrandGlyph]="glyph" ink="var(--brand-ink)" dot="var(--brand-dot)"></svg>`,
  styles: `
    :host {
      display: inline-block;
      flex: none;
      line-height: 0;
      aspect-ratio: 262 / 68;
    }
    svg {
      width: 100%;
      height: 100%;
    }
  `,
})
export class Wordmark {
  /** px; null: sized by the host's CSS height */
  readonly height = input<number | null>(24);
  readonly decorative = input(false);
  protected readonly glyph = WORDMARK;
  protected readonly name = BRAND.product;
}
