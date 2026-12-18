import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';

/**
 * The sign-in brand panel's background: an orbit system around the Innora
 * lockup. A soft halo, four tilted elliptical orbits (back half dashed and
 * faint, front half solid), six planets that grow on the front half and
 * shrink on the back, three data packets on the inner orbits, and a
 * seeded starfield.
 *
 * Drawn in a fixed 1300 x 990 box whose centre is the lockup's centre;
 * login.scss scales it with the panel, but never so small that the lockup
 * is taller than LOCKUP_H units (the clear zone below depends on it), and
 * fades it out above the footer line.
 *
 * Motion: planets move with two nested transforms (x and y follow cosine
 * and sine through a sine easing), so only transform and opacity animate
 * and nothing runs per frame in JS. Paused while the tab is hidden; with
 * prefers-reduced-motion everything stands still at its start position.
 */

/** The lockup's centre in the box. */
export const LOCKUP_CENTER = { x: 650, y: 495 } as const;

/**
 * The lockup's height in box units at the smallest scale login.scss allows
 * (box width = 1300 / LOCKUP_H x the lockup's height). Keep in step with
 * .network's width there.
 */
export const LOCKUP_H = 68;

/** The system's centre: a little below the lockup, as the orbits pass under the tagline. */
export const SYSTEM = { x: 650, y: 530, tilt: -6 } as const;

export interface Orbit {
  rx: number;
  ry: number;
  /** seconds per lap */
  period: number;
  /** opacity of the front (solid) half; the back half is fainter */
  front: number;
}

export const ORBITS: readonly Orbit[] = [
  { rx: 340, ry: 150, period: 40, front: 0.45 },
  { rx: 470, ry: 205, period: 66, front: 0.32 },
  { rx: 600, ry: 262, period: 104, front: 0.2 },
  { rx: 730, ry: 320, period: 150, front: 0.1 },
];

export type BodyKind = 'moon' | 'ringed' | 'plain' | 'comet' | 'faint' | 'packet';

export interface Body {
  kind: BodyKind;
  orbit: number;
  /** radius at the orbit's sides (it grows 28% in front and shrinks 28% behind) */
  r: number;
  /** start position, 0-1 of a lap */
  phase: number;
  /** seconds per lap; defaults to the orbit's */
  period?: number;
  accent?: boolean;
}

export const BODIES: readonly Body[] = [
  { kind: 'moon', orbit: 0, r: 8, phase: 0.02, accent: true },
  { kind: 'ringed', orbit: 1, r: 6.5, phase: 0.42, accent: false },
  { kind: 'plain', orbit: 1, r: 4.5, phase: 0.86 },
  { kind: 'comet', orbit: 2, r: 7, phase: 0.7, accent: true },
  { kind: 'plain', orbit: 2, r: 5, phase: 0.2 },
  { kind: 'faint', orbit: 3, r: 5, phase: 0.55 },
  { kind: 'packet', orbit: 0, r: 2.2, phase: 0.5, period: 14, accent: true },
  { kind: 'packet', orbit: 1, r: 2.2, phase: 0.1, period: 18, accent: true },
  { kind: 'packet', orbit: 1, r: 2.2, phase: 0.62, period: 22, accent: true },
];

/** How far a body reaches from its centre at full size (moon orbit, ring). */
export function bodyExtent(b: Body): number {
  return b.kind === 'moon' ? b.r + MOON.distance + MOON.r : b.kind === 'ringed' ? b.r * 2 : b.r;
}

export const MOON = { distance: 13, r: 2.5, period: 7 } as const;
const DEPTH = 0.28;
/** Comet trail: copies lagging behind (seconds), fading. */
const TRAIL = [0.6, 1.2, 1.8];

/** A point of an orbit (angle t in radians, 0 = right, clockwise), relative to the lockup's centre. */
export function orbitPoint(o: Orbit, t: number): { x: number; y: number; depth: number } {
  const a = (SYSTEM.tilt * Math.PI) / 180;
  const x = o.rx * Math.cos(t);
  const y = o.ry * Math.sin(t);
  return {
    x: x * Math.cos(a) - y * Math.sin(a) + SYSTEM.x - LOCKUP_CENTER.x,
    y: x * Math.sin(a) + y * Math.cos(a) + SYSTEM.y - LOCKUP_CENTER.y,
    depth: Math.sin(t),
  };
}

export const depthScale = (depth: number) => 1 + DEPTH * depth;

/**
 * Boxes nothing may enter (lockup and tagline, relative to the lockup's
 * centre), from the lockup's layout in login.scss: 5.17 h wide, the
 * tagline 0.6 h below it, 0.29 h tall and 0.92 x the lockup's width.
 */
export const CLEAR_RECTS = (() => {
  const h = LOCKUP_H;
  return [
    { left: -2.585 * h, right: 2.585 * h, top: -0.5 * h, bottom: 0.5 * h },
    { left: -2.38 * h, right: 2.38 * h, top: 1.1 * h, bottom: 1.39 * h },
  ];
})();

/** Seeded random numbers (mulberry32): the same starfield every time. */
function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** ~100 stars, none near the lockup and tagline; ~15% twinkle. */
export const STARS = (() => {
  const rand = seeded(20261219);
  const margin = 40;
  const stars: { x: number; y: number; r: number; o: number; twinkle: number | null; delay: number }[] = [];
  while (stars.length < 100) {
    const x = rand() * 1300;
    const y = rand() * 990;
    const rx = x - LOCKUP_CENTER.x;
    const ry = y - LOCKUP_CENTER.y;
    const [lockup, tagline] = CLEAR_RECTS;
    if (rx > lockup.left - margin && rx < lockup.right + margin && ry > lockup.top - margin && ry < tagline.bottom + margin) continue;
    const r = 0.6 + rand() * 1.1;
    const o = 0.25 + rand() * 0.45;
    const twinkle = rand() < 0.15 ? 3 + rand() * 4 : null;
    stars.push({ x: +x.toFixed(1), y: +y.toFixed(1), r: +r.toFixed(2), o: +o.toFixed(2), twinkle, delay: +(rand() * -6).toFixed(2) });
  }
  return stars;
})();

/** The two halves of an orbit, in the system's own frame. */
const halves = (o: Orbit) => ({
  back: `M${-o.rx} 0 A${o.rx} ${o.ry} 0 0 1 ${o.rx} 0`,
  front: `M${o.rx} 0 A${o.rx} ${o.ry} 0 0 1 ${-o.rx} 0`,
});

/** One moving thing: the CSS custom properties and its static (reduced-motion) pose. */
function mover(b: Body, lag = 0) {
  const o = ORBITS[b.orbit];
  const period = b.period ?? o.period;
  const t = 2 * Math.PI * b.phase;
  const depth = Math.sin(t);
  return {
    vars: {
      '--rx': `${o.rx}px`,
      '--ry': `${o.ry}px`,
      '--T': `${period}s`,
      // the x animation starts at the right (cos), the y one a quarter lap later (sin)
      '--dx': `${-(b.phase * period) + lag}s`,
      '--dy': `${-(b.phase * period) + lag - period / 4}s`,
    },
    x: `translate(${(o.rx * Math.cos(t)).toFixed(1)}px, 0)`,
    y: `translate(0, ${(o.ry * depth).toFixed(1)}px) scale(${depthScale(depth).toFixed(3)})`,
    opacity: (0.75 + 0.25 * depth).toFixed(2),
  };
}

@Component({
  selector: 'app-login-orbits',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', '[class.paused]': 'hidden()' },
  template: `
    <svg viewBox="0 0 1300 990" fill="none" focusable="false">
      <g class="stars">
        @for (s of stars; track $index) {
          <circle [attr.cx]="s.x" [attr.cy]="s.y" [attr.r]="s.r" [style.opacity]="s.o"
            [class.twinkle]="s.twinkle !== null" [style.animation-duration.s]="s.twinkle" [style.animation-delay.s]="s.delay" />
        }
      </g>

      <g class="halo" [attr.transform]="'translate(' + system.x + ' ' + (lockup.y + 15) + ')'">
        <ellipse rx="300" ry="118" />
        <ellipse rx="225" ry="88" />
        <ellipse rx="150" ry="60" />
      </g>

      <g [attr.transform]="'translate(' + system.x + ' ' + system.y + ') rotate(' + system.tilt + ')'">
        @for (o of orbits; track o.rx) {
          <path class="orbit back" [attr.d]="o.back" [style.opacity]="o.front * 0.55" />
          <path class="orbit front" [attr.d]="o.front_" [style.opacity]="o.front" />
        }

        @for (m of movers; track $index) {
          <g class="mx" [style]="m.vars" [style.transform]="m.x">
            <g class="my" [style.transform]="m.y" [style.opacity]="m.opacity">
              @switch (m.kind) {
                @case ('moon') {
                  <circle class="accent" [attr.r]="m.r" />
                  <g class="moon"><circle class="accent" [attr.cx]="moon.distance" [attr.r]="moon.r" opacity="0.8" /></g>
                }
                @case ('ringed') {
                  <circle class="planet" [attr.r]="m.r" />
                  <ellipse class="ring" [attr.rx]="m.r * 2" [attr.ry]="m.r * 0.6" transform="rotate(-18)" />
                }
                @case ('packet') {
                  <circle class="accent" [attr.r]="m.r" opacity="0.85" />
                }
                @case ('faint') {
                  <circle class="planet" [attr.r]="m.r" opacity="0.45" />
                }
                @default {
                  <circle [class]="m.accent ? 'accent' : 'planet'" [attr.r]="m.r" [attr.opacity]="m.trail ?? null" />
                }
              }
            </g>
          </g>
        }
      </g>
    </svg>
  `,
  styles: `
    :host {
      display: block;
      --sine: cubic-bezier(0.37, 0, 0.63, 1);
    }

    svg {
      display: block;
      width: 100%;
      height: 100%;
      overflow: visible;
    }

    .stars circle {
      fill: var(--lp-star);
    }

    .stars .twinkle {
      animation: twinkle 4s ease-in-out infinite alternate;
    }

    .halo ellipse {
      fill: var(--lp-accent);
      opacity: 0.05;
    }

    .orbit {
      stroke: var(--lp-orbit);
      stroke-width: 1;
    }

    .orbit.back {
      stroke-dasharray: 2 6;
    }

    .planet {
      fill: var(--lp-planet);
    }

    .accent {
      fill: var(--lp-accent);
    }

    .ring {
      fill: none;
      stroke: var(--lp-accent);
      stroke-width: 1.5;
    }

    /* x follows cos, y sin (a quarter lap later); the same sine easing on
       every half lap makes both exact enough to read as an ellipse */
    .mx {
      animation: orbit-x var(--T) var(--sine) var(--dx) infinite;
    }

    .my {
      animation: orbit-y var(--T) var(--sine) var(--dy) infinite;
    }

    .moon {
      animation: spin 7s linear infinite; /* MOON.period */
    }

    :host(.paused) *,
    :host(.paused) .stars .twinkle {
      animation-play-state: paused;
    }

    @keyframes orbit-x {
      0%, 100% { transform: translate(var(--rx), 0); }
      50% { transform: translate(calc(-1 * var(--rx)), 0); }
    }

    /* behind (top): small and dim; in front (bottom): large and bright */
    @keyframes orbit-y {
      0%, 100% { transform: translate(0, calc(-1 * var(--ry))) scale(0.72); opacity: 0.5; } /* 1 - DEPTH */
      50% { transform: translate(0, var(--ry)) scale(1.28); opacity: 1; } /* 1 + DEPTH */
    }

    @keyframes spin {
      to { transform: rotate(1turn); }
    }

    @keyframes twinkle {
      to { opacity: 0.08; }
    }

    @media (prefers-reduced-motion: reduce) {
      .mx, .my, .moon, .stars .twinkle { animation: none; }
    }
  `,
})
export class LoginOrbits {
  protected readonly stars = STARS;
  protected readonly lockup = LOCKUP_CENTER;
  protected readonly system = SYSTEM;
  protected readonly moon = MOON;
  protected readonly orbits = ORBITS.map((o) => {
    const h = halves(o);
    return { ...o, back: h.back, front_: h.front };
  });
  protected readonly movers = BODIES.flatMap((b) => {
    const main = { ...mover(b), kind: b.kind, r: b.r, accent: !!b.accent, trail: null as number | null };
    if (b.kind !== 'comet') return [main];
    // the trail: smaller, fading copies where the comet was a moment ago
    const trail = TRAIL.map((lag, i) => ({
      ...mover(b, lag),
      kind: 'plain' as BodyKind,
      r: +(b.r * (0.75 - i * 0.15)).toFixed(2),
      accent: true,
      trail: +(0.55 - i * 0.16).toFixed(2),
    }));
    return [...trail.reverse(), main];
  });

  /** CSS animations keep running in a hidden tab; stop them there. */
  protected readonly hidden = signal(document.hidden);

  constructor() {
    const onVisibility = () => this.hidden.set(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    inject(DestroyRef).onDestroy(() => document.removeEventListener('visibilitychange', onVisibility));
  }
}
