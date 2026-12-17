import { effect, Injectable, Signal, signal, untracked } from '@angular/core';

/**
 * Entrance animations (card fade-up stagger, count-up) run on a page's first
 * load in this session only: never when the page comes back with cached
 * data, and never on a background refresh.
 *   protected readonly entrance = signal(inject(Entrance).first('dashboard'));
 */
@Injectable({ providedIn: 'root' })
export class Entrance {
  private readonly seen = new Set<string>();

  /** true the first time `page` asks in this session, false afterwards */
  first(page: string): boolean {
    if (this.seen.has(page)) return false;
    this.seen.add(page);
    return true;
  }
}


/**
 * Turns true a frame after `ready()` first does (and stays true). A page uses
 * it to render a heavy block below the fold one frame later, behind a
 * same-size skeleton, so the data's arrival isn't one long frame.
 * Call in an injection context (a field initializer).
 */
export function afterFirstPaint(ready: () => boolean): Signal<boolean> {
  const out = signal(false);
  effect(() => {
    if (!ready() || untracked(out)) return;
    requestAnimationFrame(() => setTimeout(() => out.set(true)));
  });
  return out.asReadonly();
}
