import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { BRAND } from '../../core/config/brand';
import { LOCKUP, SYMBOL } from '../brand/brand-geometry';
import { BrandGlyphSvg } from '../brand/brand-glyph';

const { viewBox: VB, tile: T, wordmark: W } = LOCKUP;

/**
 * The Innora lockup: the tile mark beside the wordmark. `size` is the
 * tile's height in px and everything scales from it; null leaves the
 * height to the host's CSS (the width follows). Colours follow the mode:
 * --brand-tile* for the tile (navy in both modes, a faint ring on dark;
 * invertInDark: a white tile on dark), --brand-ink / --brand-dot for the
 * wordmark.
 *
 *   <app-brand-lockup [size]="28" />
 */
@Component({
  selector: 'app-brand-lockup',
  imports: [BrandGlyphSvg],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.role]': 'decorative() ? null : "img"',
    '[attr.aria-label]': 'decorative() ? null : name',
    '[attr.aria-hidden]': 'decorative() ? "true" : null',
    '[style.height.px]': 'size() === null ? null : size()! * ratio',
    '[style.aspect-ratio]': 'aspect',
    '[attr.data-brand-invert]': 'invertInDark() ? "" : null',
  },
  template: `
    <svg [attr.viewBox]="viewBox" aria-hidden="true" focusable="false">
      <svg:svg [appBrandGlyph]="symbol" ink="var(--brand-tile-ink)" dot="var(--brand-tile-dot)" tile="var(--brand-tile)" ring="var(--brand-tile-ring)"
        [attr.x]="tile.x" [attr.y]="tile.y" [attr.width]="tile.size" [attr.height]="tile.size" />
      <svg:svg [appBrandGlyph]="wordmark" ink="var(--brand-ink)" dot="var(--brand-dot)"
        [attr.x]="word.x" [attr.y]="word.y" [attr.width]="word.width" [attr.height]="word.height" />
    </svg>
  `,
  styles: `
    :host {
      display: inline-block;
      flex: none;
      line-height: 0;
    }
    svg {
      width: 100%;
      height: 100%;
      overflow: visible;
    }
  `,
})
export class BrandLockup {
  /** tile height in px; null: sized by CSS */
  readonly size = input<number | null>(32);
  readonly decorative = input(false);
  /** dark mode: white tile, navy symbol (the sign-in page only) */
  readonly invertInDark = input(false);

  protected readonly name = BRAND.product;
  protected readonly ratio = VB.height / T.size;
  protected readonly aspect = `${VB.width} / ${VB.height}`;
  protected readonly viewBox = `${VB.x} ${VB.y} ${VB.width} ${VB.height}`;
  protected readonly symbol = SYMBOL;
  protected readonly wordmark = LOCKUP.wordmarkGlyph;
  protected readonly tile = T;
  protected readonly word = W;
}
