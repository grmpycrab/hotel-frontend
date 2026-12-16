import { Component, input, model } from '@angular/core';

export interface FilterChip {
  value: string;
  label: string;
  /** shown after the label when set */
  count?: number | null;
}

/**
 * Toggleable filters. Single select by default (clicking the active chip
 * clears it); with `multiple`, any number can be on.
 *   <app-filter-chips [chips]="chips" [(selected)]="filters" />
 */
@Component({
  selector: 'app-filter-chips',
  template: `
    @for (c of chips(); track c.value) {
      <button type="button" class="chip" [attr.aria-pressed]="isOn(c.value)" (click)="toggle(c.value)">
        {{ c.label }}
        @if (c.count !== undefined && c.count !== null) { <span class="count">{{ c.count }}</span> }
      </button>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      min-height: 2rem;
      padding: var(--space-1) var(--space-3);
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-pill);
      background: var(--surface);
      color: var(--text-secondary);
      font: inherit;
      font-size: var(--text-sm);
      cursor: pointer;
      transition: background-color var(--duration-fast) var(--ease-out), border-color var(--duration-fast) var(--ease-out);
    }
    .chip:hover { border-color: var(--primary); }
    .chip:focus-visible { outline: none; box-shadow: var(--focus-ring); }
    /* selected: accent tint and a full accent border, clearly unlike the rest */
    .chip[aria-pressed='true'] {
      border-color: var(--primary);
      background: color-mix(in srgb, var(--primary) 14%, var(--surface));
      box-shadow: inset 0 0 0 1px var(--primary);
      color: var(--primary-text);
      font-weight: var(--weight-strong);
    }
    .chip[aria-pressed='true'] .count {
      background: var(--primary);
      color: var(--on-primary);
    }
    .count {
      padding: 0 var(--space-2);
      border-radius: var(--radius-pill);
      background: var(--surface-muted);
      color: var(--text);
      font-size: var(--text-xs);
    }
  `,
  host: { role: 'group' },
})
export class FilterChips {
  readonly chips = input.required<FilterChip[]>();
  readonly multiple = input(false);
  readonly selected = model<string[]>([]);

  protected isOn(value: string): boolean {
    return this.selected().includes(value);
  }

  protected toggle(value: string): void {
    const on = this.isOn(value);
    if (this.multiple()) {
      this.selected.set(on ? this.selected().filter((v) => v !== value) : [...this.selected(), value]);
    } else {
      this.selected.set(on ? [] : [value]);
    }
  }
}
