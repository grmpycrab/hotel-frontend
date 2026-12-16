import { Dialog, DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { ComponentType } from '@angular/cdk/portal';
import { booleanAttribute, Component, DestroyRef, inject, Injectable, input } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { Observable, filter, map, merge } from 'rxjs';

import { IconComponent } from '../components/icon/icon.component';
import { Button } from './button';

export interface ConfirmOptions {
  title: string;
  /** one sentence on what will happen */
  message: string;
  /** exactly what is affected, e.g. ['Booking #42 · Ana Cruz', 'Rooms 101, 102'] */
  affects?: string[];
  confirmLabel: string;
  cancelLabel?: string;
  /** red confirm button for destructive actions (default true) */
  danger?: boolean;
}

/** Asked before unsaved edits are thrown away (drawer close, leaving a page). */
export const DISCARD_CHANGES: ConfirmOptions = {
  title: 'Discard your changes?',
  message: "What you've entered hasn't been saved.",
  confirmLabel: 'Discard',
  cancelLabel: 'Keep editing',
};

/**
 * Modal confirm for destructive actions (cancel booking, refund, delete)
 * and slide-in drawers for viewing/editing without leaving a list. Both use
 * CDK Dialog: focus is trapped inside, Esc closes, focus returns after.
 */
@Injectable({ providedIn: 'root' })
export class Dialogs {
  private readonly dialog = inject(Dialog);
  private readonly overlay = inject(Overlay);

  /** Emits true when confirmed, false when cancelled or dismissed. */
  confirm(options: ConfirmOptions): Observable<boolean> {
    const ref = this.dialog.open<boolean>(ConfirmDialog, {
      data: options,
      role: 'alertdialog',
      ariaLabelledBy: 'confirm-title',
      ariaDescribedBy: 'confirm-message',
      panelClass: 'app-modal-panel',
      backdropClass: 'app-backdrop',
      autoFocus: 'first-tabbable',
    });
    return ref.closed.pipe(map((result) => result === true));
  }

  /**
   * Opens `component` in a drawer from the right. The component reads `data`
   * with inject(DIALOG_DATA) and closes with inject(DialogRef).close(result).
   * Wrap its template in <app-drawer title="…">. `wide` gives room for
   * full detail screens (booking, guest). Esc and backdrop clicks go
   * through the drawer frame, so it can ask before discarding edits.
   */
  drawer<R, D>(component: ComponentType<unknown>, data?: D, options: { wide?: boolean } = {}): DialogRef<R> {
    return this.dialog.open<R>(component, {
      data,
      disableClose: true,
      panelClass: 'app-drawer-panel',
      backdropClass: 'app-backdrop',
      autoFocus: 'first-heading',
      width: options.wide ? 'min(48rem, 100vw)' : 'min(32rem, 100vw)',
      height: '100%',
      positionStrategy: this.overlay.position().global().right('0').top('0'),
    }) as DialogRef<R>;
  }
}

@Component({
  selector: 'app-confirm-dialog',
  imports: [Button],
  template: `
    <h2 id="confirm-title">{{ data.title }}</h2>
    <p id="confirm-message">{{ data.message }}</p>
    @if (data.affects?.length) {
      <ul>
        @for (item of data.affects; track item) { <li>{{ item }}</li> }
      </ul>
    }
    <div class="actions">
      <button appButton variant="secondary" type="button" (click)="ref.close(false)">{{ data.cancelLabel ?? 'Keep it' }}</button>
      <button appButton [variant]="data.danger === false ? 'primary' : 'danger'" type="button" (click)="ref.close(true)">
        {{ data.confirmLabel }}
      </button>
    </div>
  `,
  styles: `
    :host {
      display: block;
      padding: var(--space-5);
    }
    h2 {
      margin: 0 0 var(--space-2);
      font-size: var(--text-lg);
      font-weight: var(--weight-strong);
    }
    p {
      margin: 0;
      color: var(--text-secondary);
    }
    ul {
      margin: var(--space-4) 0 0;
      padding: var(--space-3) var(--space-3) var(--space-3) var(--space-5);
      border-radius: var(--radius-control);
      background: var(--surface-muted);
      font-size: var(--text-sm);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: var(--space-2);
      margin-top: var(--space-5);
    }
  `,
})
export class ConfirmDialog {
  protected readonly data = inject<ConfirmOptions>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
}

/**
 * Frame for drawer content: title, close button, scrolling body, optional footer.
 * Bind [dirty] on a form drawer: Esc, the backdrop, the close button and
 * close() (wire the form's Cancel to it) then ask before discarding edits.
 * Saving closes through DialogRef directly and is never asked about.
 */
@Component({
  selector: 'app-drawer',
  imports: [IconComponent],
  template: `
    <header>
      <h2 tabindex="-1">{{ title() }}</h2>
      <button type="button" class="close" aria-label="Close" (click)="close()"><app-icon name="close" /></button>
    </header>
    <div class="body"><ng-content /></div>
    <footer><ng-content select="[drawer-footer]" /></footer>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      padding: var(--space-4) var(--space-5);
      border-bottom: 1px solid var(--border);
    }
    h2 {
      margin: 0;
      font-size: var(--text-lg);
      font-weight: var(--weight-strong);
      outline: none;
    }
    .close {
      display: grid;
      place-items: center;
      padding: var(--space-2);
      border: none;
      border-radius: var(--radius-control);
      background: transparent;
      color: var(--text-secondary);
      cursor: pointer;
    }
    .close:hover { background: var(--surface-muted); }
    .close:focus-visible { outline: none; box-shadow: var(--focus-ring); }
    .body {
      flex: 1;
      overflow-y: auto;
      padding: var(--space-5);
    }
    footer {
      display: flex;
      justify-content: flex-end;
      gap: var(--space-2);
      padding: var(--space-4) var(--space-5);
      border-top: 1px solid var(--border);
    }
    footer:empty { display: none; }
  `,
})
export class Drawer {
  readonly title = input.required<string>();
  /** the form inside has unsaved edits */
  readonly dirty = input(false, { transform: booleanAttribute });

  private readonly ref = inject(DialogRef);
  private readonly dialogs = inject(Dialogs);
  private asking = false;

  constructor() {
    merge(this.ref.backdropClick, this.ref.keydownEvents.pipe(filter((e) => e.key === 'Escape' && !e.defaultPrevented)))
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => this.close());
    // a link inside (Open full page, a guest name) or search moved the app on:
    // the drawer belongs to the page it was opened over (CDK's closeOnNavigation
    // only sees browser back/forward, not router navigation)
    inject(Router)
      .events.pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe(() => this.ref.close());
  }

  /** Closes without a result, asking first when there are unsaved edits. */
  close(): void {
    if (!this.dirty()) {
      this.ref.close();
      return;
    }
    if (this.asking) return;
    this.asking = true;
    this.dialogs.confirm(DISCARD_CHANGES).subscribe((discard) => {
      this.asking = false;
      if (discard) this.ref.close();
    });
  }
}
