import { booleanAttribute, Component, computed, Directive, inject, input } from '@angular/core';

let nextId = 0;

/**
 * Label, helper text and inline error around one native control.
 *   <app-field label="Email" helper="Optional for staff" [error]="errors().email">
 *     <input appControl type="email" [(ngModel)]="email" />
 *   </app-field>
 * The control gets the id, aria-describedby and aria-invalid automatically.
 */
@Component({
  selector: 'app-field',
  template: `
    <label class="label" [attr.for]="id">
      {{ label() }}
      @if (optional()) { <span class="optional">(optional)</span> }
    </label>
    <ng-content />
    @if (error()) {
      <p class="error" [id]="id + '-error'" role="alert">{{ error() }}</p>
    } @else if (helper()) {
      <p class="helper" [id]="id + '-helper'">{{ helper() }}</p>
    }
  `,
  styleUrl: './field.scss',
  host: { '[class.invalid]': '!!error()' },
})
export class Field {
  readonly label = input.required<string>();
  readonly helper = input<string | null>(null);
  readonly error = input<string | null | undefined>(null);
  readonly optional = input(false, { transform: booleanAttribute });

  readonly id = `field-${++nextId}`;
  readonly describedBy = computed(() => (this.error() ? `${this.id}-error` : this.helper() ? `${this.id}-helper` : null));
}

/** Marks the native input/select/textarea inside an <app-field>. */
@Directive({
  selector: 'input[appControl], select[appControl], textarea[appControl], button[appControl]',
  host: {
    class: 'control',
    '[id]': 'field.id',
    '[attr.aria-describedby]': 'field.describedBy()',
    '[attr.aria-invalid]': '!!field.error() || null',
  },
})
export class Control {
  protected readonly field = inject(Field);
}
