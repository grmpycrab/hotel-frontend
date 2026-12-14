import { Directive, effect, ElementRef, inject, input, OnDestroy } from '@angular/core';

/**
 * Animates a number from its previous value to the new one (ease-out, ~600ms).
 * Usage: <strong [appCountUp]="12"></strong> or with a formatter:
 *   <strong [appCountUp]="48250" [countUpFormat]="peso"></strong>
 * Users who prefer reduced motion get the final value at once.
 */
@Directive({ selector: '[appCountUp]' })
export class CountUpDirective implements OnDestroy {
  readonly appCountUp = input.required<number>();
  readonly countUpFormat = input<(n: number) => string>((n) => String(Math.round(n)));

  private readonly el = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
  private shown = 0;
  private frame = 0;

  constructor() {
    effect(() => this.animateTo(this.appCountUp(), this.countUpFormat()));
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.frame);
  }

  private animateTo(target: number, format: (n: number) => string): void {
    cancelAnimationFrame(this.frame);
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || typeof requestAnimationFrame !== 'function' || target === this.shown) {
      this.shown = target;
      this.el.textContent = format(target);
      return;
    }

    const from = this.shown;
    const start = performance.now();
    const duration = 600;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      this.shown = from + (target - from) * (1 - Math.pow(1 - t, 3));
      this.el.textContent = format(t === 1 ? target : this.shown);
      if (t < 1) this.frame = requestAnimationFrame(step);
      else this.shown = target;
    };
    this.frame = requestAnimationFrame(step);
  }
}
