import { Component, inject, Injectable, signal } from '@angular/core';

import { IconComponent } from '../components/icon/icon.component';

export type ToastKind = 'success' | 'error' | 'info';

export interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
  /** e.g. { label: 'Undo', run: () => ... } */
  action?: { label: string; run: () => void };
}

const DURATION_MS = 5000;

/**
 * Short confirmations ("Guest checked in") with an optional action such as
 * Undo. Shown by <app-toast-host>, placed once in the app shell.
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly toasts = signal<Toast[]>([]);
  private nextId = 0;

  success(message: string, action?: Toast['action']): void {
    this.show('success', message, action);
  }

  error(message: string, action?: Toast['action']): void {
    this.show('error', message, action);
  }

  /** returns the toast's id (to replace it later, e.g. grouped notifications) */
  info(message: string, action?: Toast['action']): number {
    return this.show('info', message, action);
  }

  dismiss(id: number): void {
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }

  private show(kind: ToastKind, message: string, action?: Toast['action']): number {
    const toast: Toast = { id: ++this.nextId, kind, message, action };
    this.toasts.update((list) => [...list.slice(-2), toast]); // at most 3 on screen
    setTimeout(() => this.dismiss(toast.id), action ? DURATION_MS * 2 : DURATION_MS);
    return toast.id;
  }
}

@Component({
  selector: 'app-toast-host',
  imports: [IconComponent],
  template: `
    @for (t of toasts.toasts(); track t.id) {
      <div class="toast" [attr.data-kind]="t.kind" [attr.role]="t.kind === 'error' ? 'alert' : 'status'">
        <span class="text">{{ t.message }}</span>
        @if (t.action; as a) {
          <button type="button" class="action" (click)="a.run(); toasts.dismiss(t.id)">{{ a.label }}</button>
        }
        <button type="button" class="close" aria-label="Dismiss" (click)="toasts.dismiss(t.id)">
          <app-icon name="close" />
        </button>
      </div>
    }
  `,
  styles: `
    :host {
      position: fixed;
      right: var(--space-5);
      bottom: var(--space-5);
      z-index: var(--z-toast);
      display: grid;
      gap: var(--space-2);
      width: min(24rem, calc(100vw - 2 * var(--space-5)));
    }
    .toast {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-3) var(--space-3) var(--space-3) var(--space-4);
      border-left: 4px solid var(--info);
      border-radius: var(--radius-card);
      background: var(--surface);
      box-shadow: var(--shadow-raised);
      color: var(--text);
      font-size: var(--text-sm);
      animation: slide-in var(--dur-base) var(--ease-out);
    }
    .toast[data-kind='success'] { border-left-color: var(--success); }
    .toast[data-kind='error'] { border-left-color: var(--danger); }
    .text { flex: 1; }
    button {
      border: none;
      background: transparent;
      color: inherit;
      font: inherit;
      cursor: pointer;
      border-radius: var(--radius-control);
    }
    button:focus-visible { outline: none; box-shadow: var(--focus-ring); }
    .action {
      padding: var(--space-1) var(--space-2);
      color: var(--primary-text);
      font-weight: var(--weight-strong);
    }
    .close {
      display: grid;
      place-items: center;
      padding: var(--space-1);
      color: var(--text-muted);
    }
    @keyframes slide-in {
      from { opacity: 0; transform: translateX(var(--enter-x)); }
    }
  `,
})
export class ToastHost {
  protected readonly toasts = inject(ToastService);
}
