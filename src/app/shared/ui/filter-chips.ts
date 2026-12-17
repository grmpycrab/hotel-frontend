import { NgTemplateOutlet } from '@angular/common';
import { Component, input, model } from '@angular/core';

export interface FilterChip {
  value: string;
  label: string;
  /**
   * Shown after the label. undefined: the chip has no count. null: the count
   * is still loading; its slot is kept (fixed width, tabular numbers) so the
   * chip doesn't change width when the number arrives.
   */
  count?: number | null;
  /**
   * A chip that only matters when its count is above 0 (e.g. Overdue). It is
   * always rendered, so nothing shifts when the count arrives; at 0 it is
   * dimmed and out of the tab order (unless it is the selected filter).
   * Put it at the end of the row.
   */
  quiet?: boolean;
}

/**
 * Toggleable filters. Single select by default (clicking the active chip
 * clears it); with `multiple`, any number can be on. With `allLabel`, an
 * "All" chip comes first and is on when nothing else is. Chips show their
 * `count` when set. On phones the chips stay on one row that scrolls.
 * The row renders at once with its labels; counts fill in later without
 * changing any chip's width (see FilterChip.count), and a selected chip's
 * bold label has its width reserved, so the row never shifts or scrolls.
 *   <app-filter-chips [chips]="chips" allLabel="All" [allCount]="total" [(selected)]="filters" />
 */
@Component({
  selector: 'app-filter-chips',
  imports: [NgTemplateOutlet],
  template: `
    @if (allLabel(); as all) {
      <button type="button" class="chip" [attr.aria-pressed]="!selected().length" (click)="selected.set([])">
        <span class="label" [attr.data-label]="all">{{ all }}</span>&ngsp;
        @if (allCount() !== undefined) { <ng-container *ngTemplateOutlet="count; context: { $implicit: allCount() }" /> }
      </button>
    }
    @for (c of chips(); track c.value) {
      @let dim = !!c.quiet && c.count === 0 && !isOn(c.value);
      <button
        type="button"
        class="chip"
        [class.dim]="dim"
        [attr.tabindex]="dim ? -1 : null"
        [attr.aria-pressed]="isOn(c.value)"
        (click)="toggle(c.value)"
      >
        <span class="label" [attr.data-label]="c.label">{{ c.label }}</span>&ngsp;
        @if (c.count !== undefined) { <ng-container *ngTemplateOutlet="count; context: { $implicit: c.count }" /> }
      </button>
    }
    <ng-template #count let-n>
      @if (n === null) {
        <span class="count" aria-hidden="true"><span class="app-bone" style="--w: 100%"></span></span>
      } @else {
        <span class="count">{{ n }}</span>
      }
    </ng-template>
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      min-width: 0;
    }
    /* phones: one row that scrolls sideways instead of wrapping */
    @media (max-width: 767px) {
      :host {
        flex-wrap: nowrap;
        overflow-x: auto;
        scroll-snap-type: x proximity;
        scrollbar-width: none;
        /* room for the focus ring */
        padding: 4px 2px;
        margin: -4px -2px;
      }
      :host::-webkit-scrollbar {
        display: none;
      }
      .chip {
        flex: none;
        scroll-snap-align: start;
      }
    }
    .chip {
      display: inline-flex;
      white-space: nowrap;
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
      transition: background-color var(--dur-fast) var(--ease-in-out), border-color var(--dur-fast) var(--ease-in-out),
        opacity var(--dur-fast) var(--ease-in-out);
    }
    .chip:hover { border-color: var(--primary); }
    /* a quiet chip with nothing in it: still there (no shift), but receded */
    .chip.dim { opacity: 0.45; }
    /* the bold (selected) label's width is always reserved, so selecting a
       chip doesn't widen it and push the rest of the row */
    .label {
      display: inline-flex;
      flex-direction: column;
    }
    .label::after {
      content: attr(data-label);
      height: 0;
      overflow: hidden;
      visibility: hidden;
      font-weight: var(--weight-strong);
    }
    .chip:focus-visible { outline: none; box-shadow: var(--focus-ring); }
    /* selected: accent fill and colour only. The border keeps its 1px width
       in every state, so a selected chip is no larger than the rest and its
       visible edge stays on the content edge. */
    .chip[aria-pressed='true'] {
      border-color: var(--primary);
      background: color-mix(in srgb, var(--primary) 18%, var(--surface));
      color: var(--primary-text);
      font-weight: var(--weight-strong);
    }
    .chip[aria-pressed='true'] .count {
      background: var(--primary);
      color: var(--on-primary);
    }
    /* fixed minimum width and tabular digits: 0-999 all fit, so the chip
       keeps its width while the count loads and when it changes */
    .count {
      box-sizing: content-box;
      min-width: 3ch;
      padding: 0 var(--space-2);
      border-radius: var(--radius-pill);
      background: var(--surface-muted);
      color: var(--text);
      font-size: var(--text-xs);
      font-variant-numeric: tabular-nums;
      text-align: center;
    }
    .count .app-bone {
      height: 0.7em;
    }
  `,
  host: { role: 'group' },
})
export class FilterChips {
  readonly chips = input.required<FilterChip[]>();
  readonly multiple = input(false);
  /** label of a leading "All" chip (clears the selection); none when null */
  readonly allLabel = input<string | null>(null);
  /** undefined: no count on "All"; null: loading (slot kept) */
  readonly allCount = input<number | null | undefined>(undefined);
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
