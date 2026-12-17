import { Directive, effect, ElementRef, inject, input, OnDestroy } from '@angular/core';

/**
 * Animates a number up from 0 when it first shows (ease-out, --dur-slow),
 * but only with `countUpAnimate` on: pages turn it on for their first load
 * only, never for cached data or a background refresh. Later changes, and
 * users who prefer reduced motion, get the new value at once.
 * Usage: <strong [appCountUp]="12" [countUpAnimate]="firstLoad"></strong>
 *   <strong [appCountUp]="48250" [countUpFormat]="peso"></strong>
 */
@Directive({ selector: '[appCountUp]' })
export class CountUpDirective implements OnDestroy {
  readonly appCountUp = input.required<number>();
  readonly countUpFormat = input<(n: number) => string>((n) => String(Math.round(n)));
  readonly countUpAnimate = input(false);

  private readonly el = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
  private shown = 0;
  private target = 0;
  private frame = 0;
  private started = false;

  constructor() {
    effect(() => this.animateTo(this.appCountUp(), this.countUpFormat(), this.countUpAnimate()));
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.frame);
  }

  private animateTo(target: number, format: (n: number) => string, animate: boolean): void {
    if (this.frame && target === this.target) return; // already on its way there
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.target = target;
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    // only the first value counts up; a refresh shows the new number at once
    if (!animate || this.started || reduced || typeof requestAnimationFrame !== 'function' || target === this.shown) {
      this.started = true;
      this.shown = target;
      this.el.textContent = format(target);
      return;
    }
    this.started = true;

    const from = this.shown;
    const start = performance.now();
    const duration = parseFloat(getComputedStyle(this.el).getPropertyValue('--dur-slow')) || 300;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      this.shown = from + (target - from) * (1 - Math.pow(1 - t, 3));
      this.el.textContent = format(t === 1 ? target : this.shown);
      if (t < 1) this.frame = requestAnimationFrame(step);
      else {
        this.shown = target;
        this.frame = 0;
      }
    };
    this.frame = requestAnimationFrame(step);
  }
}
