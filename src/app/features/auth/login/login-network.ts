import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';

/**
 * The sign-in brand panel's background: a hub centred on the Innora lockup.
 * Three faint dashed rings, a few nodes on them and links that mostly run
 * outward, weighted toward the upper right and lower left. Everything fades
 * outward; three indigo nodes pulse and two dots travel along links.
 *
 * Drawn in a fixed 1300 x 990 box centred on the lockup; login.scss scales
 * it with the panel (never so small that the clear zone would shrink below
 * the lockup and tagline) and fades it out above the footer line.
 *
 * Motion: only transform and opacity animate. Paused while the tab is
 * hidden; static with prefers-reduced-motion.
 */

export const NETWORK_CENTER = { x: 650, y: 495 } as const;
export const RADII = [230, 340, 470] as const;

/**
 * No node or link inside this box (units from the centre, y down): the
 * lockup and tagline plus ~40 px, at the smallest scale login.scss allows.
 */
export const CLEAR_ZONE = { left: -232, right: 232, top: -82, bottom: 148 } as const;

/** A node: [ring, angle in degrees] (0 = right, clockwise). */
export type NodeRef = readonly [ring: number, angle: number];

/** Nodes per ring; inner ones sit only above or below the clear zone. */
export const NODES: readonly NodeRef[] = [
  [0, 105], [0, 125], [0, 235], [0, 285], [0, 315],
  [1, 120], [1, 150], [1, 215], [1, 300], [1, 340],
  [2, 152], [2, 175], [2, 228], [2, 285], [2, 312], [2, 345],
];

/**
 * Links: mostly outward; two short chords on the inner ring. No thin
 * triangles (every angle >= 20 degrees; see the spec).
 */
export const LINKS: readonly (readonly [NodeRef, NodeRef])[] = [
  [[0, 285], [0, 315]], [[0, 105], [0, 125]],
  [[0, 285], [1, 300]], [[0, 315], [1, 300]], [[0, 315], [1, 340]],
  [[0, 105], [1, 120]], [[0, 125], [1, 120]], [[0, 125], [1, 150]], [[0, 235], [1, 215]],
  [[1, 215], [2, 228]],
  [[1, 300], [2, 285]], [[1, 300], [2, 312]], [[1, 340], [2, 312]], [[1, 340], [2, 345]],
  [[1, 120], [2, 152]], [[1, 150], [2, 152]], [[1, 150], [2, 175]],
];

/** Accent nodes (pulse, staggered) and travelling dots (along a link). */
const ACCENTS: readonly NodeRef[] = [[0, 285], [1, 150], [1, 340]];
const TRAVEL: { from: NodeRef; to: NodeRef; delay: number }[] = [
  { from: [0, 315], to: [1, 340], delay: 0 },
  { from: [0, 125], to: [1, 150], delay: 3.3 },
];

/** Node radius per ring (smaller outward). */
const NODE_R = [4.5, 3.4, 2.4];

/** A node's position, relative to the centre (`absolute`: in the 1300 x 990 box). */
export function nodePoint([ring, angle]: NodeRef, absolute = true): { x: number; y: number } {
  const a = (angle * Math.PI) / 180;
  const x = RADII[ring] * Math.cos(a);
  const y = RADII[ring] * Math.sin(a);
  return absolute ? { x: +(NETWORK_CENTER.x + x).toFixed(1), y: +(NETWORK_CENTER.y + y).toFixed(1) } : { x, y };
}

const path = (links: readonly (readonly [NodeRef, NodeRef])[]) =>
  links
    .map(([a, b]) => {
      const p = nodePoint(a);
      const q = nodePoint(b);
      return `M${p.x} ${p.y} L${q.x} ${q.y}`;
    })
    .join(' ');

/** A link's fade tier: 2 if it reaches the outer ring, else its inner end's ring. */
const tier = ([a, b]: readonly [NodeRef, NodeRef]) => (Math.max(a[0], b[0]) === 2 ? 2 : Math.min(a[0], b[0]));

/** Per ring: its orbit, its nodes, and the links of its fade tier. */
const RINGS = RADII.map((r, i) => ({
  r,
  nodes: NODES.filter(([ring]) => ring === i).map((n) => ({ ...nodePoint(n), r: NODE_R[i] })),
  links: path(LINKS.filter((link) => tier(link) === i)),
}));

@Component({
  selector: 'app-login-network',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', '[class.paused]': 'hidden()' },
  template: `
    <svg viewBox="0 0 1300 990" fill="none" focusable="false">
      @for (ring of rings; track ring.r; let i = $index) {
        <g [class]="'ring ring-' + i">
          <circle class="orbit" [attr.cx]="center.x" [attr.cy]="center.y" [attr.r]="ring.r" />
          @if (ring.links) {
            <path class="links" [attr.d]="ring.links" />
          }
          @for (n of ring.nodes; track $index) {
            <circle class="node" [attr.cx]="n.x" [attr.cy]="n.y" [attr.r]="n.r" />
          }
        </g>
      }
      @for (a of accents; track $index; let i = $index) {
        <circle class="halo" [attr.cx]="a.x" [attr.cy]="a.y" r="12" [style.animation-delay.s]="i * 1.6" />
        <circle class="accent" [attr.cx]="a.x" [attr.cy]="a.y" r="5" />
      }
      @for (t of travel; track $index) {
        <circle class="traveller" [attr.cx]="t.x" [attr.cy]="t.y" r="1.6"
          [style.--dx.px]="t.dx" [style.--dy.px]="t.dy" [style.animation-delay.s]="t.delay" />
      }
    </svg>
  `,
  styles: `
    :host {
      display: block;
      color: var(--lp-line);
    }

    svg {
      display: block;
      width: 100%;
      height: 100%;
      overflow: visible;
    }

    .orbit {
      stroke: currentColor;
      stroke-width: 1;
      stroke-dasharray: 3 7;
      transform-box: view-box;
      transform-origin: 650px 495px;
      animation: spin 180s linear infinite;
    }

    .links {
      stroke: currentColor;
      stroke-width: 1;
    }

    .node {
      fill: currentColor;
    }

    /* fade outward: links reaching the outer ring are faintest, the rest
       by their inner end; nodes and rings by ring */
    .ring-0 .links { opacity: 0.45; }
    .ring-1 .links { opacity: 0.28; }
    .ring-2 .links { opacity: 0.14; }
    .ring-0 .node { opacity: 0.6; }
    .ring-1 .node { opacity: 0.36; }
    .ring-2 .node { opacity: 0.16; }
    .ring-0 .orbit { opacity: 0.4; }
    .ring-1 .orbit { opacity: 0.26; animation-duration: 210s; animation-direction: reverse; }
    .ring-2 .orbit { opacity: 0.14; animation-duration: 160s; }

    .accent,
    .halo,
    .traveller {
      fill: var(--lp-accent);
    }

    .halo {
      opacity: 0;
      transform-box: fill-box;
      transform-origin: center;
      animation: pulse 4.8s var(--ease-in-out) infinite;
    }

    .traveller {
      opacity: 0;
      animation: travel 6.5s linear infinite;
    }

    :host(.paused) * {
      animation-play-state: paused;
    }

    @keyframes spin {
      to { transform: rotate(1turn); }
    }

    @keyframes pulse {
      0% { opacity: 0.35; transform: scale(0.4); }
      60%, 100% { opacity: 0; transform: scale(1.6); }
    }

    @keyframes travel {
      0% { opacity: 0; transform: translate(0, 0); }
      12% { opacity: 0.5; }
      70% { opacity: 0.5; transform: translate(var(--dx), var(--dy)); }
      80%, 100% { opacity: 0; transform: translate(var(--dx), var(--dy)); }
    }

    @media (prefers-reduced-motion: reduce) {
      .orbit, .halo, .traveller { animation: none; }
      .traveller { display: none; }
    }
  `,
})
export class LoginNetwork {
  protected readonly center = NETWORK_CENTER;
  protected readonly rings = RINGS;
  protected readonly accents = ACCENTS.map((n) => nodePoint(n));
  protected readonly travel = TRAVEL.map(({ from, to, delay }) => {
    const p = nodePoint(from);
    const q = nodePoint(to);
    return { ...p, dx: +(q.x - p.x).toFixed(1), dy: +(q.y - p.y).toFixed(1), delay };
  });

  /** CSS animations keep running in a hidden tab; stop them there. */
  protected readonly hidden = signal(document.hidden);

  constructor() {
    const onVisibility = () => this.hidden.set(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    inject(DestroyRef).onDestroy(() => document.removeEventListener('visibilitychange', onVisibility));
  }
}
