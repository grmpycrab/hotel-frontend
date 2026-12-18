/**
 * The Innora brand drawings, in one place. The symbol is provisional: to
 * replace it, edit this file only (BrandMark, Wordmark and BrandLockup render whatever
 * is here). Generated from public/assets/brand/*.svg; keep those files in
 * step when the drawing changes (they are the favicon/og-image sources).
 *
 * Each shape has a role, coloured by the component: 'ink' (the strokes)
 * and 'dot' (the indigo dot). Numbers are in the glyph's viewBox units.
 */
export interface BrandShape {
  el: 'path' | 'circle' | 'rect';
  role: 'ink' | 'dot';
  d?: string;
  cx?: number;
  cy?: number;
  r?: number;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  rx?: number;
  /** stroke width; absent: the shape is filled */
  stroke?: number;
  /** round stroke caps */
  round?: boolean;
  transform?: string;
}

export interface BrandGlyph {
  viewBox: string;
  /** corner radius of the navy tile behind the symbol (tile variant) */
  tileRadius?: number;
  shapes: BrandShape[];
}

/** The symbol (innora-mark.svg without its tile), drawn on a 96-unit grid. */
export const SYMBOL: BrandGlyph = {
  viewBox: '0 0 96 96',
  tileRadius: 22,
  shapes: [
    { el: 'path', role: 'ink', d: 'M28 49 V67', stroke: 10, round: true },
    { el: 'circle', role: 'dot', cx: 28, cy: 32, r: 6 },
    { el: 'path', role: 'ink', d: 'M48 67 V49 a10 10 0 0 1 20 0 V67', stroke: 10, round: true },
  ],
};

/** The 16px drawing (innora-mark-16.svg): used below 24px, where the large one blurs. */
export const SYMBOL_16: BrandGlyph = {
  viewBox: '0 0 16 16',
  tileRadius: 4,
  shapes: [
    { el: 'rect', role: 'ink', x: 3, y: 8, width: 2, height: 5 },
    { el: 'rect', role: 'dot', x: 3, y: 4, width: 2, height: 2, rx: 1 },
    { el: 'path', role: 'ink', d: 'M8 13 V9 a2 2 0 0 1 4 0 V13', stroke: 2 },
  ],
};

/** The wordmark "innora" (innora-wordmark.svg). */
export const WORDMARK: BrandGlyph = {
  viewBox: '-2 37 262 68',
  shapes: [
    { el: 'path', role: 'ink', d: 'M10 64 V96', stroke: 9, round: true },
    { el: 'circle', role: 'dot', cx: 10, cy: 47, r: 5.5 },
    { el: 'path', role: 'ink', d: 'M34 64 V96 M34 76 a12 12 0 0 1 24 0 V96', stroke: 9, round: true, transform: 'translate(-4 0)' },
    { el: 'path', role: 'ink', d: 'M82 64 V96 M82 76 a12 12 0 0 1 24 0 V96', stroke: 9, round: true, transform: 'translate(-4 0)' },
    { el: 'circle', role: 'ink', cx: 146, cy: 80, r: 16, stroke: 9, round: true, transform: 'translate(-4 0)' },
    { el: 'path', role: 'ink', d: 'M186 64 V96 M186 80 a16 16 0 0 1 16 -16', stroke: 9, round: true, transform: 'translate(-4 0)' },
    { el: 'circle', role: 'ink', cx: 237, cy: 80, r: 16, stroke: 9, round: true, transform: 'translate(-4 0)' },
    { el: 'path', role: 'ink', d: 'M253 64 V96', stroke: 9, round: true, transform: 'translate(-4 0)' },
  ],
};

/**
 * Where the wordmark's ink sits in its viewBox (stroke edges included):
 * BrandLockup aligns the tile to these. Update with the drawing.
 */
export const WORDMARK_INK = {
  left: 5.5,
  right: 253.5,
  /** top of the i's dot */
  dotTop: 41.5,
  /** top of the letters (x-height) */
  lettersTop: 59.5,
  /** bottom of the letters */
  baseline: 100.5,
} as const;

/**
 * The lockup (tile beside the wordmark), in wordmark units. The tile is
 * 1.1x the wordmark's full height (i-dot top to baseline), centred on the
 * letters (not the dot), with a gap of 0.35x the tile height. In the
 * lockup the i's dot sits lower (and as wide as the stem), so the
 * wordmark's top is level with the tile's top edge (`wordmarkGlyph`; the
 * standalone wordmark keeps its dot).
 */
export const LOCKUP = (() => {
  const ink = WORDMARK_INK;
  const tile = 1.1 * (ink.baseline - ink.dotTop);
  const tileX = ink.left - 0.35 * tile - tile;
  const tileY = (ink.lettersTop + ink.baseline) / 2 - tile / 2;
  // The dot's top moves down to the tile's top; to keep it clear of the i's
  // stem it narrows to the stem's width (9 units), which leaves a 3-unit gap.
  const dotTop = Math.max(ink.dotTop, tileY);
  const dotR = Math.min(5.5, (ink.lettersTop - 3 - dotTop) / 2);
  const wordmarkGlyph: BrandGlyph = {
    ...WORDMARK,
    shapes: WORDMARK.shapes.map((s) => (s.role === 'dot' && s.el === 'circle' ? { ...s, cy: dotTop + dotR, r: dotR } : s)),
  };
  const top = Math.min(dotTop, tileY);
  const bottom = Math.max(ink.baseline, tileY + tile);
  const [wx, wy, ww, wh] = WORDMARK.viewBox.split(' ').map(Number);
  return {
    viewBox: { x: tileX, y: top, width: ink.right - tileX, height: bottom - top },
    tile: { x: tileX, y: tileY, size: tile },
    wordmark: { x: wx, y: wy, width: ww, height: wh },
    wordmarkGlyph,
  };
})();
