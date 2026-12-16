import { Component, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';

import { AuthService } from '../../core/services/auth.service';
import { IconComponent } from '../components/icon/icon.component';
import { PREVIEW_LOCK_REASON } from './preview-lock';

export interface MenuItem<K extends string = string> {
  key: K;
  label: string;
  /** red: cancel, delete, refund… (the caller still asks to confirm) */
  danger?: boolean;
  /** shown but not usable; the reason is read out and shown on hover */
  disabledReason?: string;
}

let nextId = 0;

/**
 * "⋯" button with a menu of less common or destructive actions, so a row
 * shows only its next step and View.
 *   <app-overflow-menu [items]="items" label="More actions for booking #12" (select)="run($event)" />
 * The menu opens in the top layer (popover), so a scrolling table never clips
 * it. Keyboard: Enter / Space / ArrowDown open it, arrows move, Escape closes
 * and returns focus to the button. Changes are locked in read-only preview.
 */
@Component({
  selector: 'app-overflow-menu',
  imports: [IconComponent],
  template: `
    <button
      #trigger
      type="button"
      class="trigger"
      [attr.aria-label]="label()"
      aria-haspopup="menu"
      [attr.aria-expanded]="open()"
      [attr.aria-controls]="menuId"
      (click)="toggle()"
      (keydown.arrowDown)="$event.preventDefault(); show(0)"
    >
      <app-icon name="more" />
    </button>
    <div
      #menu
      popover
      role="menu"
      class="menu"
      [id]="menuId"
      [attr.aria-label]="label()"
      (toggle)="onToggle($event)"
      (keydown)="onKey($event)"
    >
      @for (item of items(); track item.key) {
        <button
          type="button"
          role="menuitem"
          class="item"
          [class.danger]="item.danger"
          [attr.aria-disabled]="reason(item) ? true : null"
          [attr.title]="reason(item)"
          [attr.aria-description]="reason(item)"
          (click)="pick(item)"
        >
          {{ item.label }}
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: inline-flex;
    }

    .trigger {
      display: inline-grid;
      place-items: center;
      width: 32px;
      height: 32px;
      border: 1px solid transparent;
      border-radius: var(--radius-control);
      background: none;
      color: var(--text-secondary);
      cursor: pointer;

      &:hover,
      &[aria-expanded='true'] {
        background: var(--surface-muted);
        color: var(--text);
      }

      &:focus-visible {
        outline: none;
        box-shadow: var(--focus-ring);
      }
    }

    .menu {
      position: fixed;
      inset: auto;
      margin: 0;
      min-width: 180px;
      padding: var(--space-1);
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
      box-shadow: var(--shadow-raised);
      color: var(--text);
    }

    .item {
      display: block;
      width: 100%;
      padding: var(--space-2) var(--space-3);
      border: none;
      border-radius: var(--radius-control);
      background: none;
      color: inherit;
      font: inherit;
      font-size: var(--text-sm);
      text-align: left;
      cursor: pointer;

      &:is(:hover, :focus-visible) {
        outline: none;
        background: var(--surface-muted);
      }

      &.danger {
        color: var(--danger-text);

        &:is(:hover, :focus-visible) {
          background: var(--danger-soft);
        }
      }

      &[aria-disabled='true'] {
        color: var(--text-muted);
        cursor: not-allowed;
      }
    }
  `,
})
export class OverflowMenu<K extends string = string> {
  readonly items = input.required<MenuItem<K>[]>();
  /** accessible name, e.g. "More actions for booking #12" */
  readonly label = input('More actions');
  /** items that change data; locked while a super admin previews a role */
  readonly changesData = input(true);
  readonly select = output<K>();

  protected readonly menuId = `overflow-menu-${++nextId}`;
  protected readonly open = signal(false);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly menu = viewChild.required<ElementRef<HTMLElement>>('menu');
  private readonly auth = inject(AuthService);

  protected reason(item: MenuItem<K>): string | null {
    if (item.disabledReason) return item.disabledReason;
    return this.changesData() && this.auth.user()?.previewing ? PREVIEW_LOCK_REASON : null;
  }

  protected toggle(): void {
    if (this.open()) this.close();
    else this.show(null);
  }

  /** open below the button (above it near the bottom of the screen), right-aligned */
  protected show(focusIndex: number | null): void {
    const menu = this.menu().nativeElement;
    menu.showPopover();
    const r = this.trigger().nativeElement.getBoundingClientRect();
    const h = menu.offsetHeight;
    const below = r.bottom + 4 + h <= window.innerHeight;
    menu.style.top = `${below ? r.bottom + 4 : Math.max(4, r.top - 4 - h)}px`;
    menu.style.left = `${Math.max(4, r.right - menu.offsetWidth)}px`;
    if (focusIndex !== null) this.focusItem(focusIndex);
  }

  protected onToggle(event: Event): void {
    this.open.set((event as ToggleEvent).newState === 'open');
  }

  protected pick(item: MenuItem<K>): void {
    if (this.reason(item)) return;
    this.close();
    this.select.emit(item.key);
  }

  protected onKey(event: KeyboardEvent): void {
    const items = this.itemButtons();
    const i = items.indexOf(document.activeElement as HTMLElement);
    const moves: Record<string, number> = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 };
    if (event.key in moves) {
      event.preventDefault();
      this.focusItem((moves[event.key] + items.length) % items.length);
    } else if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') event.preventDefault();
      this.close();
    }
  }

  private close(): void {
    const menu = this.menu().nativeElement;
    if (menu.matches(':popover-open')) menu.hidePopover();
    this.trigger().nativeElement.focus();
  }

  private focusItem(index: number): void {
    this.itemButtons()[index]?.focus();
  }

  private itemButtons(): HTMLElement[] {
    return Array.from(this.menu().nativeElement.querySelectorAll<HTMLElement>('[role="menuitem"]'));
  }
}
