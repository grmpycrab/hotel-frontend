import { afterNextRender, ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, signal } from '@angular/core';

/**
 * Small inline stroke-icon set (24x24, currentColor), so the UI needs no
 * icon font or extra dependency. Decorative by default (aria-hidden);
 * give the surrounding control its own accessible name.
 *
 * Optical alignment: each glyph sits inside empty side space, so an icon
 * that starts (or ends) a line looks indented against the text above it.
 * `edge="start"` shifts the icon left by its own measured side space, so
 * its visible edge lines up with the text; `edge="end"` shifts right (a
 * trailing arrow under right-aligned text). The shift is visual only
 * (translate), so the layout around it doesn't move.
 *
 *   <p class="place"><app-icon name="mapPin" edge="start" />Cebu</p>
 */
const PATHS = {
  dashboard: 'M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 9h8V3h-8z',
  calendar: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  plus: 'M12 5v14M5 12h14',
  bed: 'M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8M2 16h20M6 10V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v4',
  tag: 'M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8zM7.5 7.5h.01',
  users: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  wallet: 'M20 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V5M17 14h.01',
  badge: 'M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M9 2h6v4H9zM12 11a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM8 19a4 4 0 0 1 8 0',
  building: 'M3 21h18M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1M10 21v-3h4v3',
  menu: 'M3 6h18M3 12h18M3 18h18',
  back: 'M19 12H5M12 19l-7-7 7-7',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  close: 'M18 6 6 18M6 6l12 12',
  chevronUp: 'm18 15-6-6-6 6',
  inbox: 'M22 12h-6l-2 3h-4l-2-3H2M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z',
  chevronDown: 'M6 9l6 6 6-6',
  chevronLeft: 'M15 18l-6-6 6-6',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  cash: 'M2 6h20v12H2zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 12h.01M18 12h.01',
  card: 'M2 5h20v14H2zM2 10h20M6 15h4',
  phone: 'M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2',
  download: 'M12 3v12M7 10l5 5 5-5M4 21h16',
  chevronRight: 'M9 18l6-6-6-6',
  arrowRight: 'M5 12h14M13 6l6 6-6 6',
  locate: 'M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 1v4M12 19v4M1 12h4M19 12h4',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01',
  arrowIn: 'M12 3v12M7 10l5 5 5-5M5 21h14',
  arrowOut: 'M12 21V9M7 14l5-5 5 5M5 3h14',
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  bell: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  key: 'M21 2l-2 2m-7.6 7.6a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8zm0 0L15.5 7.5m0 0 3 3L22 7l-3-3m-3.5 3.5L19 4',
  eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  check: 'M20 6 9 17l-5-5',
  star: 'm12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z',
  message: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
  ban: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM4.9 4.9l14.2 14.2',
  // amenities and the public hotel page
  wifi: 'M2 8.8a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 20h.01',
  pool: 'M2 20c2 0 2-1.5 4-1.5S8 20 10 20s2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5M8 16V5a2 2 0 0 1 4 0M16 16V5a2 2 0 0 0-4 0M8 9h8M8 13h8',
  car: 'M3 13l2-6h14l2 6v5h-2.5M5.5 18H3v-5M3 13h18M7 18a2 2 0 1 0 4 0 2 2 0 0 0-4 0M13 18a2 2 0 1 0 4 0 2 2 0 0 0-4 0',
  beach: 'M2 20h20M12 20 8 8M3 9a9 9 0 0 1 14-3l-9 2zM15 20a3 3 0 0 1 6 0',
  utensils: 'M5 2v8a2 2 0 0 0 4 0V2M7 10v12M19 15V2a4 4 0 0 0-4 4v7h4zM19 15v7',
  snowflake: 'M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M9 4l3 2 3-2M9 20l3-2 3 2',
  shower: 'M4 20 14 6M10 4a6 6 0 0 1 8 8zM13 15h.01M16 18h.01M10 18h.01M13 21h.01',
  tv: 'M3 7h18v12H3zM8 3l4 4 4-4M8 22h8',
  fridge: 'M6 2h12v20H6zM6 10h12M9 5v2M9 13v3',
  coffee: 'M4 9h13v5a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6zM17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 2v3M12 2v3',
  briefcase: 'M3 7h18v13H3zM8 7V4h8v3M3 13h18',
  mapPin: 'M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  image: 'M3 4h18v16H3zM8.5 10.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM21 15l-5-5L5 20',
  minus: 'M5 12h14',
  external: 'M14 4h6v6M20 4 10 14M18 14v6H4V6h6',
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  upload: 'M12 16V4M6 10l6-6 6 6M4 20h16',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  more: 'M4 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0M11 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0M18 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0',
  globe: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20',
  eyeOff: 'M17.9 17.9A10.1 10.1 0 0 1 12 20c-7 0-11-8-11-8a18.5 18.5 0 0 1 5.1-5.9M9.9 4.2A9.1 9.1 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.2 3.2M14.1 14.1a3 3 0 1 1-4.2-4.2M1 1l22 22',
} as const;

export type IconName = keyof typeof PATHS;

/** An icon name stored as data (e.g. amenities.icon), or 'check' when the set has no such icon. */
export function iconOrDefault(name: string | null | undefined): IconName {
  return name && Object.prototype.hasOwnProperty.call(PATHS, name) ? (name as IconName) : 'check';
}

@Component({
  selector: 'app-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.translate]': 'shift()' },
  template: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
         stroke-linejoin="round" aria-hidden="true" focusable="false">
      <path [attr.d]="d()" />
    </svg>
  `,
  styles: `
    :host { display: inline-flex; width: 1.15em; height: 1.15em; flex: none; }
    svg { width: 100%; height: 100%; }
  `,
})
export class IconComponent {
  readonly name = input.required<IconName>();
  /** Pull the glyph's visible edge onto the text edge; see the class comment. */
  readonly edge = input<'start' | 'end' | null>(null);
  protected readonly d = computed(() => PATHS[this.name()]);

  /** Measured glyph bounds, in viewBox units (0-24), per icon name. */
  private readonly bounds = signal<{ left: number; right: number } | null>(null);

  protected readonly shift = computed(() => {
    const edge = this.edge();
    const b = this.bounds() ?? (edge ? measured.get(this.name()) : undefined);
    if (!edge || !b) return null;
    // the box is 24 units wide, so a % of the icon's own width is size-agnostic
    const units = edge === 'start' ? -b.left : 24 - b.right;
    return units ? `${((units / 24) * 100).toFixed(2)}% 0` : null;
  });

  constructor() {
    const host = inject(ElementRef<HTMLElement>);
    afterNextRender(() => {
      if (!this.edge() || measured.has(this.name())) return;
      const path = (host.nativeElement as HTMLElement).querySelector('path');
      if (!path || typeof path.getBBox !== 'function') return;
      const box = path.getBBox();
      if (!box.width) return;
      // the stroke (2 units, round caps) paints 1 unit past the geometry
      const b = { left: Math.max(0, box.x - 1), right: Math.min(24, box.x + box.width + 1) };
      measured.set(this.name(), b);
      this.bounds.set(b);
    });
  }
}

/** Glyph bounds are fixed per icon: measure each name once per page. */
const measured = new Map<IconName, { left: number; right: number }>();
