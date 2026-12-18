import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { BrandGlyph } from './brand-geometry';

/**
 * Draws a brand glyph (brand-geometry.ts) inside the host <svg>, with the
 * given ink and dot colours (any CSS colour, e.g. var(--brand-ink)) and an
 * optional tile (with an optional edge ring) behind it. Used by BrandMark, Wordmark and BrandLockup only.
 */
@Component({
  selector: 'svg[appBrandGlyph]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.viewBox]': 'glyph().viewBox',
    'aria-hidden': 'true',
    focusable: 'false',
  },
  template: `
    @if (tile(); as fill) {
      <!-- the ring: a 2px stroke on the edge, half clipped by the svg: 1px inside -->
      <svg:rect width="100%" height="100%" [attr.rx]="glyph().tileRadius" [style.fill]="fill"
        [style.stroke]="ring()" stroke-width="2" vector-effect="non-scaling-stroke" />
    }
    @for (s of glyph().shapes; track $index) {
      @switch (s.el) {
        @case ('path') {
          <svg:path [attr.d]="s.d" [attr.transform]="s.transform ?? null"
            [style.fill]="s.stroke ? 'none' : paint(s.role)" [style.stroke]="s.stroke ? paint(s.role) : null"
            [attr.stroke-width]="s.stroke ?? null" [attr.stroke-linecap]="s.round ? 'round' : null" />
        }
        @case ('circle') {
          <svg:circle [attr.cx]="s.cx" [attr.cy]="s.cy" [attr.r]="s.r" [attr.transform]="s.transform ?? null"
            [style.fill]="s.stroke ? 'none' : paint(s.role)" [style.stroke]="s.stroke ? paint(s.role) : null"
            [attr.stroke-width]="s.stroke ?? null" [attr.stroke-linecap]="s.round ? 'round' : null" />
        }
        @case ('rect') {
          <svg:rect [attr.x]="s.x" [attr.y]="s.y" [attr.width]="s.width" [attr.height]="s.height"
            [attr.rx]="s.rx ?? null" [attr.transform]="s.transform ?? null" [style.fill]="paint(s.role)" />
        }
      }
    }
  `,
})
export class BrandGlyphSvg {
  readonly glyph = input.required<BrandGlyph>({ alias: 'appBrandGlyph' });
  readonly ink = input.required<string>();
  readonly dot = input.required<string>();
  /** fill of a rounded tile behind the glyph; null: none */
  readonly tile = input<string | null>(null);
  /** colour of a 1px edge ring on the tile; null: none */
  readonly ring = input<string | null>(null);

  protected paint(role: 'ink' | 'dot'): string {
    return role === 'ink' ? this.ink() : this.dot();
  }
}
