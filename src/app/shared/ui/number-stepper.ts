import { Component, input, model } from '@angular/core';
import { IconComponent } from '../components/icon/icon.component';

/**
 * − value + for small counts (adults, children, rooms). Keyboard: the two
 * buttons, or ArrowUp / ArrowDown on the value. Announces the new value.
 *   <app-number-stepper label="Adults" [min]="1" [max]="50" [(value)]="adults" />
 */
@Component({
  selector: 'app-number-stepper',
  imports: [IconComponent],
  template: `
    <button type="button" class="step" [disabled]="value() <= min()" [attr.aria-label]="'Fewer ' + label().toLowerCase()" (click)="set(value() - 1)">
      <app-icon name="minus" />
    </button>
    <output
      class="value"
      tabindex="0"
      role="spinbutton"
      [attr.aria-label]="label()"
      [attr.aria-valuenow]="value()"
      [attr.aria-valuemin]="min()"
      [attr.aria-valuemax]="max()"
      aria-live="polite"
      (keydown.arrowup)="$event.preventDefault(); set(value() + 1)"
      (keydown.arrowdown)="$event.preventDefault(); set(value() - 1)"
      >{{ value() }}</output
    >
    <button type="button" class="step" [disabled]="value() >= max()" [attr.aria-label]="'More ' + label().toLowerCase()" (click)="set(value() + 1)">
      <app-icon name="plus" />
    </button>
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      min-height: 2.75rem;
    }
    .step {
      display: inline-grid;
      place-items: center;
      width: 2.5rem;
      height: 2.5rem;
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-control);
      background: var(--surface);
      color: var(--text);
      cursor: pointer;
    }
    .step:hover:not(:disabled) { border-color: var(--primary); }
    .step:disabled { opacity: 0.45; cursor: default; }
    .step:focus-visible, .value:focus-visible { outline: none; box-shadow: var(--focus-ring); }
    .value {
      min-width: 2ch;
      border-radius: var(--radius-control);
      font: var(--type-item);
      font-variant-numeric: tabular-nums;
      text-align: center;
    }
  `,
})
export class NumberStepper {
  readonly label = input.required<string>();
  readonly min = input(0);
  readonly max = input(50);
  readonly value = model(0);

  protected set(n: number): void {
    this.value.set(Math.min(this.max(), Math.max(this.min(), n)));
  }
}
