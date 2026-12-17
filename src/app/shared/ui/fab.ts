import { Dialog } from '@angular/cdk/dialog';
import { Component, computed, DestroyRef, effect, HostListener, inject, Injectable, input, output, signal, Signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { merge } from 'rxjs';

import { AuthService } from '../../core/services/auth.service';
import { IconComponent, IconName } from '../components/icon/icon.component';

/**
 * The page's primary action as a floating button, phones only (< 768px).
 * Place it last in the page template, inside the page's permission check:
 *   <app-fab label="New booking" link="/bookings/new" />
 *   <app-fab label="Record payment" icon="wallet" (pressed)="pick()" />
 * Mark the header button for the same action with class "fab-twin": it hides
 * while the FAB shows (styles.scss). The host also reserves room at the end
 * of the page so the FAB never covers the last item.
 *
 * Extended at the top of the page, a round icon while scrolling down, extended
 * again on scroll up. Not rendered in a read-only role preview; hidden while a
 * CDK drawer or modal is open, and while anything registered with FabCover is
 * open (notification panel, phone nav drawer).
 */
@Injectable({ providedIn: 'root' })
export class FabCover {
  private readonly count = signal(0);
  /** true while at least one registered panel is open */
  readonly active = computed(() => this.count() > 0);

  /** hide the FAB while open() is true; call in an injection context */
  coverWhile(open: Signal<boolean>): void {
    let covering = false;
    const set = (on: boolean) => {
      if (on !== covering) this.count.update((n) => n + (on ? 1 : -1));
      covering = on;
    };
    effect(() => set(open()));
    inject(DestroyRef).onDestroy(() => set(false));
  }
}

@Component({
  selector: 'app-fab',
  imports: [RouterLink, IconComponent],
  host: {
    '[class.active]': 'shown()',
    '[class.covered]': 'covered()',
  },
  template: `
    @if (shown()) {
      @if (link(); as to) {
        <a class="fab" [class.mini]="collapsed()" [routerLink]="to" [attr.aria-label]="collapsed() ? label() : null">
          <app-icon [name]="icon()" /><span class="text">{{ label() }}</span>
        </a>
      } @else {
        <button type="button" class="fab" [class.mini]="collapsed()" [attr.aria-label]="collapsed() ? label() : null" (click)="pressed.emit()">
          <app-icon [name]="icon()" /><span class="text">{{ label() }}</span>
        </button>
      }
    }
  `,
  styles: `
    :host {
      display: none;
    }
    @media (max-width: 767px) {
      /* the spacer: the last list item scrolls clear of the button */
      :host(.active) {
        display: block;
        height: calc(3.5rem + var(--space-4));
      }
    }
    :host(.covered) .fab {
      visibility: hidden;
    }
    .fab {
      position: fixed;
      z-index: var(--z-fab); /* under page bars, the top bar's popups and every overlay */
      right: calc(var(--space-4) + env(safe-area-inset-right, 0px));
      bottom: calc(var(--space-4) + env(safe-area-inset-bottom, 0px));
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      height: 3.5rem;
      max-width: calc(100vw - 2 * var(--space-4));
      padding: 0 var(--space-5) 0 var(--space-4);
      border: none;
      border-radius: 999px;
      background: var(--primary);
      color: var(--on-primary);
      box-shadow: var(--shadow-raised);
      font: inherit;
      font-weight: var(--weight-strong);
      text-decoration: none;
      white-space: nowrap;
      cursor: pointer;
      /* the one size animation kept: a 56px fixed button, out of the page flow,
         so it lays out nothing else; the label fades (opacity) */
      transition:
        padding var(--dur-base) var(--ease-in-out),
        background-color var(--dur-fast) var(--ease-in-out);
    }
    .fab:hover {
      background: var(--primary-hover);
    }
    .fab:focus-visible {
      outline: none;
      box-shadow: var(--focus-ring), var(--shadow-raised);
    }
    .fab app-icon {
      font-size: 1.25rem;
    }
    .text {
      overflow: hidden;
      max-width: 14rem;
      transition:
        max-width var(--dur-base) var(--ease-in-out),
        opacity var(--dur-fast) var(--ease-in-out);
    }
    .fab.mini {
      gap: 0;
      width: 3.5rem;
      padding: 0;
      justify-content: center;
    }
    .fab.mini .text {
      max-width: 0;
      opacity: 0;
    }
    @media (prefers-reduced-motion: reduce) {
      .fab,
      .text {
        transition: none;
      }
    }
  `,
})
export class Fab {
  readonly label = input.required<string>();
  readonly icon = input<IconName>('plus');
  /** route to open; without it the FAB is a button that emits (pressed) */
  readonly link = input<string | null>(null);
  readonly pressed = output<void>();

  private readonly auth = inject(AuthService);
  private readonly dialog = inject(Dialog);
  private readonly fabCover = inject(FabCover);

  protected readonly shown = computed(() => !this.auth.user()?.previewing);
  protected readonly collapsed = signal(false);
  private readonly dialogOpen = signal(this.dialog.openDialogs.length > 0);
  protected readonly covered = computed(() => this.dialogOpen() || this.fabCover.active());
  private lastY = 0;

  constructor() {
    merge(this.dialog.afterOpened, this.dialog.afterAllClosed)
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => this.dialogOpen.set(this.dialog.openDialogs.length > 0));
  }

  @HostListener('window:scroll')
  protected onScroll(): void {
    const y = window.scrollY;
    if (y < 24) this.collapsed.set(false);
    else if (y > this.lastY + 4) this.collapsed.set(true);
    else if (y < this.lastY - 4) this.collapsed.set(false);
    else return; // small jitter: keep the state and the reference point
    this.lastY = y;
  }
}
