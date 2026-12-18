import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { SYMBOL, SYMBOL_16 } from '../brand/brand-geometry';
import { BrandGlyphSvg } from '../brand/brand-glyph';

export type BrandMarkVariant = 'tile' | 'symbol' | 'mono';

const COLORS: Record<BrandMarkVariant, { ink: string; dot: string; tile: string | null }> = {
  // light: navy tile, white symbol, light indigo dot; dark: inverted (tokens)
  tile: { ink: 'var(--brand-tile-ink)', dot: 'var(--brand-tile-dot)', tile: 'var(--brand-tile)' },
  // navy + indigo on light, white + light indigo on dark (tokens)
  symbol: { ink: 'var(--brand-ink)', dot: 'var(--brand-dot)', tile: null },
  // one colour: the surrounding text colour
  mono: { ink: 'currentColor', dot: 'currentColor', tile: null },
};

/**
 * The Innora mark, drawn inline (no <img>): one mark for the whole app
 * (sidebar, sign-in, directory). `size` is the square's side in px; below
 * 24px it switches to the dedicated 16px drawing. The geometry lives in
 * brand-geometry.ts.
 *
 *   <app-brand-mark variant="tile" [size]="32" />
 */
@Component({
  selector: 'app-brand-mark',
  imports: [BrandGlyphSvg],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'aria-hidden': 'true',
    '[style.width.px]': 'size()',
    '[style.height.px]': 'size()',
  },
  template: `<svg [appBrandGlyph]="glyph()" [ink]="colors().ink" [dot]="colors().dot" [tile]="colors().tile"></svg>`,
  styles: `
    :host {
      display: inline-block;
      flex: none;
      line-height: 0;
    }
    svg {
      width: 100%;
      height: 100%;
    }
  `,
})
export class BrandMark {
  readonly variant = input<BrandMarkVariant>('tile');
  readonly size = input(32);

  protected readonly glyph = computed(() => (this.size() < 24 ? SYMBOL_16 : SYMBOL));
  protected readonly colors = computed(() => COLORS[this.variant()]);
}
