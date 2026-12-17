import { NgTemplateOutlet } from '@angular/common';
import { booleanAttribute, Component, computed, contentChild, contentChildren, DestroyRef, Directive, effect, ElementRef, inject, input, model, output, signal, TemplateRef } from '@angular/core';

import { IconComponent } from '../components/icon/icon.component';

export interface TableColumn<T = any> {
  key: string;
  label: string;
  sortable?: boolean;
  /** numbers and money: right-aligned */
  align?: 'start' | 'end';
  /** cell text and sort value; default row[key] */
  value?: (row: T) => string | number | null | undefined;
  /** supporting detail (email, nights, …): hidden first when the table gets narrow */
  secondary?: boolean;
  /** loading skeleton for a custom cell: 'person' = avatar + name + muted line */
  skeleton?: 'person';
}

export interface TableSort {
  key: string;
  dir: 'asc' | 'desc';
}

/** Custom cell: <ng-template appCell="guest" let-row>…</ng-template> */
@Directive({ selector: 'ng-template[appCell]' })
export class TableCell {
  readonly appCell = input.required<string>();
  readonly template = inject(TemplateRef);
}

/** Row actions: <ng-template appRowActions let-row>…</ng-template> */
@Directive({ selector: 'ng-template[appRowActions]' })
export class TableRowActions {
  readonly template = inject(TemplateRef);
}

/**
 * The row as a designed card when the table is narrow (instead of stacked
 * "label: value" lines). Lay it out with the global .lc classes; place the
 * row actions with `actions`:
 *   <ng-template appCard let-b let-actions="actions">
 *     <div class="lc">…<span class="lc-actions"><ng-container *ngTemplateOutlet="actions; context: { $implicit: b }" /></span></div>
 *   </ng-template>
 */
@Directive({ selector: 'ng-template[appCard]' })
export class TableCard {
  readonly template = inject(TemplateRef);
}

/** Table widths at which rows become cards; table.scss uses the same values in its container queries. */
export const CARD_WIDTH = 640;
export const CARD_WIDTH_EARLY = 900;

/**
 * Data table: sortable headers, row hover, row actions, pagination.
 * Narrow tables never clip their actions:
 *  - `secondary` columns are hidden under 920px (table width, not window);
 *  - rows become cards under 900px when the table has row actions, else 640px;
 *  - in between, the table scrolls sideways and the actions column stays
 *    pinned to the right edge.
 * Sorting is done here unless `serverSort` is set (then listen to sortChange).
 * `loading` keeps the real header and draws `loadingRows` skeleton rows of the
 * real row height (with a button-sized bone where the row actions go); in the
 * card layout each is a skeleton card with the .lc lines (head, line, foot).
 * The rows then fade in.
 */
@Component({
  selector: 'app-table',
  imports: [NgTemplateOutlet, IconComponent],
  templateUrl: './table.html',
  styleUrl: './table.scss',
  host: { '[class.has-actions]': '!!actions()', '[class.has-card]': '!!card()' },
})
export class Table<T extends Record<string, any>> {
  readonly rows = input.required<T[]>();
  readonly columns = input.required<TableColumn<T>[]>();
  /** accessible name of the table */
  readonly caption = input.required<string>();
  readonly rowId = input<(row: T) => unknown>((row) => row['id']);
  readonly sort = model<TableSort | null>(null);
  readonly serverSort = input(false);
  /** ids of rows to flash (just added or updated) */
  readonly highlight = input<unknown[]>([]);
  /** pagination: shown when total > pageSize */
  readonly page = input(1);
  readonly pageSize = input(20);
  readonly total = input<number | null>(null);
  /** rows open something on click/Enter (e.g. a drawer) */
  readonly clickable = input(false, { transform: booleanAttribute });
  readonly loading = input(false);
  readonly loadingRows = input(6);
  /** whether the skeleton card has the .lc-line row (match the appCard template) */
  readonly skeletonLine = input(true);
  protected readonly skeletonAvatar = computed(() => this.columns().some((c) => c.skeleton === 'person'));

  readonly rowClick = output<T>();
  readonly pageChange = output<number>();

  private readonly cells = contentChildren(TableCell);
  protected readonly actions = contentChild(TableRowActions);
  protected readonly card = contentChild(TableCard);

  /**
   * Which layout the container queries show: true = cards, false = table
   * cells, null = not measured yet (render both, as the CSS expects). With
   * an appCard template each row then renders only the visible half; the
   * CSS still does all the styling.
   */
  readonly cardMode = signal<boolean | null>(null);

  constructor() {
    const host: HTMLElement = inject(ElementRef).nativeElement;
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      const early = host.classList.contains('has-actions') || host.classList.contains('cards-early');
      this.cardMode.set(entry.contentRect.width <= (early ? CARD_WIDTH_EARLY : CARD_WIDTH));
    });
    observer.observe(host);
    inject(DestroyRef).onDestroy(() => observer.disconnect());
  }

  protected readonly cellTemplates = computed(() => new Map(this.cells().map((c) => [c.appCell(), c.template])));
  protected readonly skeletonRows = computed(() => Array.from({ length: this.loadingRows() }, (_, i) => i));
  /** true once the table showed skeleton rows: the real rows then fade in */
  private readonly wasLoading = signal(false);
  private readonly noteLoading = effect(() => {
    if (this.loading()) this.wasLoading.set(true);
  });
  protected readonly reveal = computed(() => !this.loading() && this.wasLoading());
  protected readonly pages = computed(() => Math.max(1, Math.ceil((this.total() ?? 0) / this.pageSize())));

  protected readonly sortedRows = computed(() => {
    const sort = this.sort();
    if (!sort || this.serverSort()) return this.rows();
    const column = this.columns().find((c) => c.key === sort.key);
    if (!column) return this.rows();
    const dir = sort.dir === 'asc' ? 1 : -1;
    return [...this.rows()].sort((a, b) => compare(this.cellValue(a, column), this.cellValue(b, column)) * dir);
  });

  protected cellValue(row: T, column: TableColumn<T>): string | number | null | undefined {
    return column.value ? column.value(row) : row[column.key];
  }

  protected ariaSort(column: TableColumn<T>): string | null {
    if (!column.sortable) return null;
    const sort = this.sort();
    return sort?.key === column.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none';
  }

  /** asc -> desc -> off */
  protected toggleSort(column: TableColumn<T>): void {
    const sort = this.sort();
    if (sort?.key !== column.key) this.sort.set({ key: column.key, dir: 'asc' });
    else if (sort.dir === 'asc') this.sort.set({ key: column.key, dir: 'desc' });
    else this.sort.set(null);
  }

  protected onRowClick(row: T): void {
    if (this.clickable()) this.rowClick.emit(row);
  }

  protected isHighlighted(row: T): boolean {
    return this.highlight().includes(this.rowId()(row));
  }

  protected onRowKey(event: KeyboardEvent, row: T): void {
    if (this.clickable() && event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      this.rowClick.emit(row);
    }
  }
}

function compare(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === null || a === undefined || a === '') return 1;
  if (b === null || b === undefined || b === '') return -1;
  const [na, nb] = [Number(a), Number(b)];
  if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}
