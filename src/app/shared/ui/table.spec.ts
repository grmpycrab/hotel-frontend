import { Component, input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CARD_WIDTH, CARD_WIDTH_EARLY, Table, TableCard, TableColumn, TableRowActions } from './table';

/** ResizeObserver stand-in: the test decides the table's width. */
class FakeResizeObserver {
  static all: FakeResizeObserver[] = [];
  target: Element | null = null;
  constructor(private readonly callback: ResizeObserverCallback) {
    FakeResizeObserver.all.push(this);
  }
  observe(target: Element): void {
    this.target = target;
  }
  disconnect(): void {
    this.target = null;
  }
  unobserve(): void {}
  resize(width: number): void {
    this.callback([{ target: this.target!, contentRect: { width } as DOMRectReadOnly } as ResizeObserverEntry], this as unknown as ResizeObserver);
  }
}

interface Row {
  id: number;
  guest: string;
}

@Component({
  imports: [Table, TableCard, TableRowActions],
  template: `
    <app-table caption="Bookings" [rows]="rows" [columns]="columns" [class.cards-early]="early()">
      <ng-template appCard let-b><div class="lc">{{ b.guest }}</div></ng-template>
      @if (withActions()) {
        <ng-template appRowActions let-b><button class="act">View</button></ng-template>
      }
    </app-table>`,
})
class Host {
  readonly early = input(false);
  readonly withActions = input(false);
  rows: Row[] = [{ id: 1, guest: 'Cruz' }, { id: 2, guest: 'Abad' }];
  columns: TableColumn<Row>[] = [{ key: 'guest', label: 'Guest' }];
}

@Component({
  imports: [Table],
  template: `<app-table caption="Guests" [rows]="rows" [columns]="columns" />`,
})
class PlainHost {
  rows: Row[] = [{ id: 1, guest: 'Cruz' }];
  columns: TableColumn<Row>[] = [{ key: 'guest', label: 'Guest' }];
}

describe('Table: renders only the layout that fits', () => {
  const original = globalThis.ResizeObserver;
  beforeEach(() => {
    FakeResizeObserver.all = [];
    globalThis.ResizeObserver = FakeResizeObserver as unknown as typeof ResizeObserver;
  });
  afterEach(() => {
    globalThis.ResizeObserver = original;
  });

  const render = <C,>(type: new () => C, inputs: Record<string, unknown> = {}): ComponentFixture<C> => {
    const f = TestBed.createComponent(type);
    for (const [k, v] of Object.entries(inputs)) f.componentRef.setInput(k, v);
    f.detectChanges();
    return f;
  };
  const resize = (f: ComponentFixture<unknown>, width: number) => {
    FakeResizeObserver.all.at(-1)!.resize(width);
    f.detectChanges();
  };
  const count = (f: ComponentFixture<unknown>) => {
    const el: HTMLElement = f.nativeElement;
    return { cells: el.querySelectorAll('tbody td:not(.card-cell)').length, cards: el.querySelectorAll('tbody td.card-cell').length };
  };

  it('renders both halves until the first measurement (CSS decides)', () => {
    expect(count(render(Host))).toEqual({ cells: 2, cards: 2 });
  });

  it('switches at the breakpoint: cards at 640px and below, cells above', () => {
    const f = render(Host);
    resize(f, CARD_WIDTH + 1);
    expect(count(f)).toEqual({ cells: 2, cards: 0 });
    resize(f, CARD_WIDTH);
    expect(count(f)).toEqual({ cells: 0, cards: 2 });
  });

  it('switches back and forth on resize', () => {
    const f = render(Host);
    resize(f, 400);
    expect(count(f)).toEqual({ cells: 0, cards: 2 });
    resize(f, 1200);
    expect(count(f)).toEqual({ cells: 2, cards: 0 });
    resize(f, 500);
    expect(count(f)).toEqual({ cells: 0, cards: 2 });
  });

  it('uses 900px for tables with row actions or cards-early', () => {
    const actions = render(Host, { withActions: true });
    resize(actions, 800);
    expect(count(actions)).toEqual({ cells: 0, cards: 2 });
    resize(actions, CARD_WIDTH_EARLY + 1);
    expect(count(actions)).toEqual({ cells: 4, cards: 0 }); // guest cell + actions cell per row

    const early = render(Host, { early: true });
    resize(early, CARD_WIDTH_EARLY);
    expect(count(early)).toEqual({ cells: 0, cards: 2 });
  });

  it('keeps label/value cells when there is no card template', () => {
    const f = render(PlainHost);
    resize(f, 300);
    expect(count(f)).toEqual({ cells: 1, cards: 0 });
  });

  it('stops observing when destroyed', () => {
    const f = render(Host);
    const observer = FakeResizeObserver.all.at(-1)!;
    f.destroy();
    expect(observer.target).toBeNull();
  });
});
