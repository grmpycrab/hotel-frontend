import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, input, output } from '@angular/core';

import { Button } from './button';

/**
 * Plain-language failure with a Retry button. Server and network failures
 * get a generic message (never raw API output); 4xx answers keep the API's
 * message, which is written for users ("Booking cannot be changed").
 */
@Component({
  selector: 'app-error-state',
  imports: [Button],
  template: `
    <div class="text">
      <strong>{{ title() }}</strong>
      <span>{{ message() }}</span>
    </div>
    <button appButton variant="secondary" size="sm" type="button" (click)="retry.emit()">Retry</button>
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-4);
      border: 1px solid color-mix(in srgb, var(--danger) 30%, transparent);
      border-radius: var(--radius-card);
      background: var(--danger-soft);
    }
    .text {
      flex: 1;
      display: grid;
      min-width: 12rem;
      font-size: var(--text-sm);
      color: var(--danger-text);
    }
  `,
  host: { role: 'alert' },
})
export class ErrorState {
  readonly error = input<unknown>(null);
  readonly title = input('Something went wrong');
  /** Replaces the message worked out from `error` (e.g. a screen's own 429 wording). */
  readonly text = input<string | null>(null);
  readonly retry = output<void>();

  protected readonly message = computed(() => this.text() ?? friendlyError(this.error()));
}

export function friendlyError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return "We couldn't reach the server. Check your connection and try again.";
    if (error.status >= 500) return 'The server had a problem. Please try again in a moment.';
    if (error.status === 429) return 'Too many requests. Please wait a moment and try again.';
    const message = (error.error as { message?: unknown } | null)?.message;
    if (typeof message === 'string' && message.trim()) return message;
    if (error.status === 404) return "We couldn't find what you were looking for.";
    if (error.status === 403) return "You don't have access to this.";
  }
  return 'Please try again.';
}

/**
 * Form-level message for a failed save. When the API's per-field errors are
 * all shown next to inputs, say only that (or nothing for a single one);
 * repeating them, or the generic "Validation failed", just adds noise.
 * Errors for keys the form has no input for (e.g. `status`) are spelled out.
 */
export function formError(error: unknown, fieldErrors: Record<string, string>, shownKeys: readonly string[]): string | null {
  const keys = Object.keys(fieldErrors);
  if (!keys.length) return friendlyError(error);
  const hidden = keys.filter((k) => !shownKeys.includes(k)).map((k) => fieldErrors[k]);
  if (hidden.length) return hidden.join(' ');
  return keys.length === 1 ? null : 'Check the highlighted fields.';
}
