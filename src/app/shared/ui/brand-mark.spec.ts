import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { BRAND, pageTitle } from '../../core/config/brand';
import { LOCKUP, WORDMARK_INK } from '../brand/brand-geometry';
import { BrandLockup } from './brand-lockup';
import { BrandMark } from './brand-mark';
import { Wordmark } from './wordmark';

@Component({
  imports: [BrandMark, Wordmark, BrandLockup],
  template: `
    <app-brand-mark id="big" [size]="32" />
    <app-brand-mark id="small" [size]="16" />
    <app-brand-mark id="symbol" variant="symbol" [size]="40" />
    <app-brand-mark id="mono" variant="mono" [size]="40" />
    <app-wordmark id="word" />
    <app-brand-lockup id="lockup" [size]="40" />
    <app-brand-lockup id="inverted" [size]="40" [invertInDark]="true" />
  `,
})
class Host {}

describe('BrandMark and Wordmark', () => {
  const render = () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };
  const svg = (el: HTMLElement, id: string) => el.querySelector(`#${id} svg`)!;

  it('draws the mark inline (no <img>), at the given size', () => {
    const el = render();
    expect(el.querySelector('img')).toBeNull();
    expect((el.querySelector('#big') as HTMLElement).style.width).toBe('32px');
    expect(svg(el, 'big').getAttribute('viewBox')).toBe('0 0 96 96');
  });

  it('uses the dedicated 16px drawing below 24px', () => {
    expect(svg(render(), 'small').getAttribute('viewBox')).toBe('0 0 16 16');
  });

  it('draws a tile only for the tile variant', () => {
    const el = render();
    expect(svg(el, 'big').querySelector('rect[width="100%"]')).not.toBeNull();
    expect(svg(el, 'symbol').querySelector('rect[width="100%"]')).toBeNull();
  });

  it('inverts the tile on dark only when asked (the sign-in page)', () => {
    const el = render();
    expect(el.querySelector('#big')!.hasAttribute('data-brand-invert')).toBe(false);
    expect(el.querySelector('#lockup')!.hasAttribute('data-brand-invert')).toBe(false);
    expect(el.querySelector('#inverted')!.hasAttribute('data-brand-invert')).toBe(true);
    // the faint ring comes from a token: transparent except on dark
    const tile = svg(el, 'big').querySelector<SVGRectElement>('rect[width="100%"]')!;
    expect(tile.style.stroke).toBe('var(--brand-tile-ring)');
  });

  it('paints the mono variant in the text colour', () => {
    const paths = [...svg(render(), 'mono').querySelectorAll('path')];
    expect(paths.every((p) => p.style.stroke === 'currentcolor')).toBe(true);
  });

  it('names the wordmark for screen readers', () => {
    const word = render().querySelector('#word')!;
    expect(word.getAttribute('role')).toBe('img');
    expect(word.getAttribute('aria-label')).toBe(BRAND.product);
  });

  it('builds tab titles as "{page} · Innora"', () => {
    expect(pageTitle('Bookings')).toBe('Bookings · Innora');
    expect(pageTitle(undefined)).toBe('Innora');
  });

  it('lays out the lockup: tile 1.1x the wordmark height, gap 0.35x, centred on the letters', () => {
    const ink = WORDMARK_INK;
    const t = LOCKUP.tile;
    expect(t.size).toBeCloseTo(1.1 * (ink.baseline - ink.dotTop));
    expect(ink.left - (t.x + t.size)).toBeCloseTo(0.35 * t.size);
    expect(t.y + t.size / 2).toBeCloseTo((ink.lettersTop + ink.baseline) / 2);
    // the i's dot is lowered so the wordmark's top meets the tile's top edge
    const dot = LOCKUP.wordmarkGlyph.shapes.find((s) => s.role === 'dot')!;
    expect(dot.cy! - dot.r!).toBeCloseTo(t.y);
    expect(LOCKUP.viewBox.y).toBeCloseTo(t.y);
  });

  it('scales the lockup from one size: the tile is `size` px tall', () => {
    const host = render().querySelector('#lockup') as HTMLElement;
    expect(parseFloat(host.style.height)).toBeCloseTo((40 * LOCKUP.viewBox.height) / LOCKUP.tile.size);
    expect(host.getAttribute('aria-label')).toBe(BRAND.product);
  });
});
