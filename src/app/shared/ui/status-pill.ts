import { Component, computed, input } from '@angular/core';

/**
 * Coloured status label. Colour comes from the status tokens (see the
 * .status rules in styles.scss); the text is always shown, so colour is
 * never the only signal.
 *   <app-status-pill [status]="booking.status" />          -> "Checked in"
 *   <app-status-pill status="pending" label="Reset requested" />
 */
@Component({
  selector: 'app-status-pill',
  template: `<span class="status" [attr.data-status]="status()">{{ text() }}</span>`,
})
export class StatusPill {
  /** API value: pending, checked_in, paid, available, out_of_service… */
  readonly status = input.required<string>();
  /** overrides the text derived from the value */
  readonly label = input<string | null>(null);

  protected readonly text = computed(() => this.label() ?? statusLabel(this.status()));
}

/** 'checked_in' -> 'Checked in', 'no_show' -> 'No-show', 'available' -> 'Ready' */
export function statusLabel(status: string): string {
  const special: Record<string, string> = { no_show: 'No-show', available: 'Ready', out_of_service: 'Out of order' };
  if (special[status]) return special[status];
  const words = status.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
