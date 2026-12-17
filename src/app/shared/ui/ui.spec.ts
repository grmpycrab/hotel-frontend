import { HttpErrorResponse } from '@angular/common/http';
import { Component, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { provideRouter } from '@angular/router';

import {
  Avatar,
  Button,
  Control,
  Dialogs,
  EmptyState,
  ErrorState,
  Field,
  FilterChip,
  FilterChips,
  friendlyError,
  KpiCard,
  LiveDot,
  PageHeader,
  RatingSummary,
  Skeleton,
  sparkPath,
  StatusPill,
  statusLabel,
  Table,
  TableCell,
  TableColumn,
  TableRowActions,
  TableSort,
  ToastHost,
  ToastService,
} from './index';

function render<T>(component: Type<T>): ComponentFixture<T> {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(component);
  fixture.detectChanges();
  return fixture;
}

const $ = (f: ComponentFixture<unknown>, sel: string) => f.nativeElement.querySelector(sel) as HTMLElement;
const $$ = (f: ComponentFixture<unknown>, sel: string) => [...f.nativeElement.querySelectorAll(sel)] as HTMLElement[];

describe('Button', () => {
  @Component({
    imports: [Button],
    template: `<button appButton variant="danger" [loading]="loading()">Cancel booking</button>
               <a appButton variant="ghost" [disabled]="true" href="/x">Link</a>`,
  })
  class Host {
    loading = signal(false);
  }

  it('applies the variant and disables itself while loading', () => {
    const f = render(Host);
    const btn = $(f, 'button');
    expect(btn.className).toContain('btn--danger');
    expect(btn.hasAttribute('disabled')).toBe(false);

    f.componentInstance.loading.set(true);
    f.detectChanges();
    expect(btn.hasAttribute('disabled')).toBe(true);
    expect(btn.getAttribute('aria-busy')).toBe('true');
    expect(btn.querySelector('.spinner')).not.toBeNull();
  });

  it('takes a disabled link out of the tab order (links have no disabled attribute)', () => {
    const a = $(render(Host), 'a');
    expect(a.getAttribute('aria-disabled')).toBe('true');
    expect(a.getAttribute('tabindex')).toBe('-1');
    expect(a.hasAttribute('disabled')).toBe(false);
  });
});

describe('Field', () => {
  @Component({
    imports: [Field, Control, FormsModule],
    template: `<app-field label="Email" helper="Optional for staff" [error]="error()">
                 <input appControl type="email" />
               </app-field>`,
  })
  class Host {
    error = signal<string | null>(null);
  }

  it('links the label, helper and error to the control', () => {
    const f = render(Host);
    const input = $(f, 'input');
    expect($(f, 'label').getAttribute('for')).toBe(input.id);
    expect(input.getAttribute('aria-describedby')).toBe(`${input.id}-helper`);
    expect(input.hasAttribute('aria-invalid')).toBe(false);

    f.componentInstance.error.set('Enter a valid email');
    f.detectChanges();
    expect(input.getAttribute('aria-describedby')).toBe(`${input.id}-error`);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect($(f, '[role=alert]').textContent).toContain('Enter a valid email');
  });
});

describe('StatusPill', () => {
  it('turns API values into sentence-case labels', () => {
    expect(statusLabel('checked_in')).toBe('Checked in');
    expect(statusLabel('no_show')).toBe('No-show');
    expect(statusLabel('available')).toBe('Ready');
    expect(statusLabel('out_of_service')).toBe('Out of order');
  });

  @Component({ imports: [StatusPill], template: `<app-status-pill status="pending" />` })
  class Host {}

  it('renders the label with its status colour hook', () => {
    const pill = $(render(Host), '.status');
    expect(pill.dataset['status']).toBe('pending');
    expect(pill.textContent?.trim()).toBe('Pending');
  });
});

describe('Avatar, EmptyState, Skeleton, LiveDot, PageHeader', () => {
  @Component({
    imports: [Avatar, EmptyState, Skeleton, LiveDot, PageHeader],
    template: `
      <app-avatar name="Ana Maria Cruz" />
      <app-empty-state icon="calendar" title="No arrivals today" message="Next arrival is tomorrow."><button>Create</button></app-empty-state>
      <app-skeleton variant="rows" [count]="4" />
      <app-live-dot />
      <app-page-header title="Bookings" [crumbs]="[{ label: 'Front desk', link: '/' }, { label: 'Bookings' }]"><button>New</button></app-page-header>
    `,
  })
  class Host {}

  it('renders each piece', () => {
    const f = render(Host);
    expect($(f, 'app-avatar').textContent?.trim()).toBe('AM');
    expect($(f, 'app-avatar').getAttribute('aria-label')).toBe('Ana Maria Cruz');
    expect($(f, 'app-empty-state').textContent).toContain('No arrivals today');
    expect($(f, 'app-empty-state button')).not.toBeNull();
    expect($$(f, 'app-skeleton .row').length).toBe(4);
    expect($(f, 'app-live-dot').textContent).toContain('Live');
    expect($(f, 'app-page-header h1').textContent).toBe('Bookings');
    expect($$(f, 'app-page-header li').map((li) => li.textContent?.trim())).toEqual(['Front desk', 'Bookings']);
  });
});

describe('ErrorState', () => {
  it('never shows raw server errors', () => {
    expect(friendlyError(new HttpErrorResponse({ status: 500, error: { message: 'SQLSTATE[42S22]' } }))).toBe(
      'The server had a problem. Please try again in a moment.',
    );
    expect(friendlyError(new HttpErrorResponse({ status: 0 }))).toContain("couldn't reach the server");
    expect(friendlyError(new HttpErrorResponse({ status: 409, error: { message: 'Room 101 is already booked' } }))).toBe(
      'Room 101 is already booked',
    );
  });

  @Component({ imports: [ErrorState], template: `<app-error-state [error]="null" (retry)="retried = true" />` })
  class Host {
    retried = false;
  }

  it('offers Retry', () => {
    const f = render(Host);
    $(f, 'button').click();
    expect(f.componentInstance.retried).toBe(true);
  });
});

describe('KpiCard', () => {
  it('draws a sparkline across the full width', () => {
    expect(sparkPath([1])).toBeNull();
    expect(sparkPath([0, 10])).toBe('M0.0,30.0 L100.0,2.0');
  });

  @Component({
    imports: [KpiCard],
    template: `<app-kpi-card label="Occupancy" [value]="78" detail="39 of 50 rooms" [progress]="0.78"
                 [trend]="{ percent: -6, text: 'Down from 9% last week' }" [sparkline]="[3, 5, 4, 8]" link="/rooms" [alert]="true" />`,
  })
  class Host {}

  it('shows the value with context', () => {
    const f = render(Host);
    expect($(f, 'a.card.alert')).not.toBeNull();
    expect($(f, '.trend').textContent).toContain('Down from 9% last week');
    expect($(f, '.trend').classList).toContain('bad');
    expect($(f, '[role=progressbar]').getAttribute('aria-valuenow')).toBe('78');
    expect($(f, '.spark path')).not.toBeNull();
  });
});

describe('Loading states (skeleton inside the component, same layout)', () => {
  @Component({
    imports: [KpiCard],
    template: `<app-kpi-card label="Occupancy" icon="bed" [loading]="loading()" [value]="78" detail="39 of 50 rooms" [sparkline]="[3, 5]" />`,
  })
  class KpiHost {
    loading = signal(true);
  }

  it('KPI card: same lines while loading, then the content fades in', () => {
    const f = render(KpiHost);
    expect($(f, '.card').getAttribute('aria-busy')).toBe('true');
    expect($$(f, '.card > *').map((e) => e.className)).toEqual(['head', 'value-row', 'trend', 'detail']);
    expect($(f, '.icon')).not.toBeNull();
    f.componentInstance.loading.set(false);
    f.detectChanges();
    expect($(f, '.card').classList).toContain('reveal');
    expect($(f, '.value').textContent).toBe('78');
    // no trend yet, but the card keeps its trend line (charts always have one)
    expect($$(f, '.card > *').map((e) => e.className.split(' ')[0])).toEqual(['head', 'value-row', 'trend', 'detail']);
  });

  @Component({
    imports: [Table],
    template: `<app-table caption="Guests" [rows]="[]" [columns]="columns" [loading]="true" [loadingRows]="3" />`,
  })
  class TableHost {
    columns: TableColumn[] = [{ key: 'guest', label: 'Guest', skeleton: 'person' }, { key: 'total', label: 'Total', align: 'end' }];
  }

  it('Table: real header and skeleton rows', () => {
    const f = render(TableHost);
    expect($$(f, 'thead th').map((th) => th.textContent?.trim())).toEqual(['Guest', 'Total']);
    expect($$(f, 'tbody tr.skeleton').length).toBe(3);
    expect($$(f, 'tbody tr:first-child td').length).toBe(2);
    expect($(f, 'tbody .person-bone .avatar-bone')).not.toBeNull();
  });

  @Component({
    imports: [FilterChips],
    template: `<app-filter-chips [chips]="chips" allLabel="All" [allCount]="null" />`,
  })
  class ChipsHost {
    chips: FilterChip[] = [{ value: 'a', label: 'Arriving', count: null }, { value: 'o', label: 'Overdue', count: 0, quiet: true }];
  }

  it('Filter chips: labels at once, count slots kept, quiet chip dimmed at 0', () => {
    const f = render(ChipsHost);
    expect($$(f, '.chip .label').map((l) => l.textContent?.trim())).toEqual(['All', 'Arriving', 'Overdue']);
    expect($$(f, '.chip .count .app-bone').length).toBe(2);
    const overdue = $$(f, '.chip')[2];
    expect(overdue.classList).toContain('dim');
    expect(overdue.getAttribute('tabindex')).toBe('-1');
  });

  @Component({
    imports: [RatingSummary],
    template: `<app-rating-summary [summary]="null" />`,
  })
  class SummaryHost {}

  it('Rating summary: the layout with bones while loading', () => {
    const f = render(SummaryHost);
    expect($(f, '.rating-summary').getAttribute('aria-busy')).toBe('true');
    expect($$(f, '.bars:not(.categories) li').length).toBe(5);
    expect($$(f, '.categories li').length).toBe(4);
  });
});

describe('FilterChips', () => {
  @Component({
    imports: [FilterChips],
    template: `<app-filter-chips [chips]="chips" [(selected)]="selected" [multiple]="multiple" />`,
  })
  class Host {
    chips: FilterChip[] = [{ value: 'today', label: 'Today', count: 3 }, { value: 'pending', label: 'Pending', count: 0 }];
    selected: string[] = [];
    multiple = false;
  }

  it('toggles one chip at a time and shows counts', () => {
    const f = render(Host);
    const [today, pending] = $$(f, 'button');
    expect(today.textContent).toContain('3');
    today.click();
    expect(f.componentInstance.selected).toEqual(['today']);
    pending.click();
    expect(f.componentInstance.selected).toEqual(['pending']);
    pending.click();
    expect(f.componentInstance.selected).toEqual([]);
    f.detectChanges();
    expect(pending.getAttribute('aria-pressed')).toBe('false');
  });
});

describe('Table', () => {
  interface Row {
    id: number;
    guest: string;
    total: number;
  }

  @Component({
    imports: [Table, TableCell, TableRowActions],
    template: `
      <app-table caption="Bookings" [rows]="rows()" [columns]="columns" [(sort)]="sort" [clickable]="true"
                 [highlight]="[2]" [total]="45" [pageSize]="20" [page]="1" (rowClick)="clicked = $event" (pageChange)="page = $event">
        <ng-template appCell="guest" let-row><b>{{ row.guest }}</b></ng-template>
        <ng-template appRowActions let-row><button class="act">View {{ row.id }}</button></ng-template>
      </app-table>`,
  })
  class Host {
    rows = signal<Row[]>([{ id: 1, guest: 'Cruz', total: 900 }, { id: 2, guest: 'Abad', total: 1500 }, { id: 3, guest: 'Lim', total: 100 }]);
    columns: TableColumn<Row>[] = [
      { key: 'guest', label: 'Guest', sortable: true },
      { key: 'total', label: 'Total', sortable: true, align: 'end' },
    ];
    sort: TableSort | null = null;
    clicked: Row | null = null;
    page = 1;
  }

  const guests = (f: ComponentFixture<Host>) => $$(f, 'tbody tr td:first-child').map((td) => td.textContent?.trim());

  it('sorts by a column: ascending, descending, then off', () => {
    const f = render(Host);
    const totalHeader = $$(f, 'th')[1];
    totalHeader.querySelector('button')!.click();
    f.detectChanges();
    expect(guests(f)).toEqual(['Lim', 'Cruz', 'Abad']);
    expect(totalHeader.getAttribute('aria-sort')).toBe('ascending');
    totalHeader.querySelector('button')!.click();
    f.detectChanges();
    expect(guests(f)).toEqual(['Abad', 'Cruz', 'Lim']);
    totalHeader.querySelector('button')!.click();
    f.detectChanges();
    expect(guests(f)).toEqual(['Cruz', 'Abad', 'Lim']);
  });

  it('uses custom cells, row actions, labels for mobile cards and row highlight', () => {
    const f = render(Host);
    expect($(f, 'tbody td b').textContent).toBe('Cruz');
    expect($$(f, '.act').map((b) => b.textContent)).toEqual(['View 1', 'View 2', 'View 3']);
    expect($(f, 'tbody td').dataset['label']).toBe('Guest');
    expect($$(f, 'tbody tr')[1].classList).toContain('flash');
  });

  it('opens a row on click or Enter, but not from its action buttons', () => {
    const f = render(Host);
    const row = $$(f, 'tbody tr')[0];
    row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(f.componentInstance.clicked?.id).toBe(1);
    f.componentInstance.clicked = null;
    ($$(f, '.act')[1]).click();
    expect(f.componentInstance.clicked).toBeNull();
  });

  it('paginates', () => {
    const f = render(Host);
    expect($(f, '.pager').textContent).toContain('Page 1 of 3');
    $$(f, '.pager button')[1].click();
    expect(f.componentInstance.page).toBe(2);
  });
});

describe('Toasts', () => {
  @Component({ imports: [ToastHost], template: `<app-toast-host />` })
  class Host {}

  it('shows a toast with Undo, runs it and dismisses', () => {
    const f = render(Host);
    const toasts = TestBed.inject(ToastService);
    let undone = false;
    toasts.success('Guest checked in', { label: 'Undo', run: () => (undone = true) });
    f.detectChanges();
    expect($(f, '.toast').getAttribute('role')).toBe('status');
    $(f, '.action').click();
    f.detectChanges();
    expect(undone).toBe(true);
    expect($(f, '.toast')).toBeNull();
  });

  it('keeps at most three on screen and announces errors', () => {
    const f = render(Host);
    const toasts = TestBed.inject(ToastService);
    ['a', 'b', 'c', 'd'].forEach((m) => toasts.info(m));
    toasts.error('Payment failed');
    f.detectChanges();
    expect($$(f, '.toast').length).toBe(3);
    expect($$(f, '.toast').at(-1)!.getAttribute('role')).toBe('alert');
  });
});

describe('Dialogs', () => {
  it('confirm names what is affected and resolves with the choice', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const dialogs = TestBed.inject(Dialogs);
    let answer: boolean | undefined;
    dialogs
      .confirm({ title: 'Cancel booking?', message: 'The rooms become available again.', affects: ['Booking #42 · Ana Cruz'], confirmLabel: 'Cancel booking' })
      .subscribe((v) => (answer = v));
    await new Promise((r) => setTimeout(r));

    const panel = document.querySelector('.app-modal-panel') as HTMLElement;
    expect(panel.textContent).toContain('Booking #42 · Ana Cruz');
    expect(panel.querySelector('[role=alertdialog], .cdk-dialog-container')?.getAttribute('role')).toBe('alertdialog');
    const confirm = [...panel.querySelectorAll('button')].find((b) => b.textContent?.includes('Cancel booking'))!;
    expect(confirm.className).toContain('btn--danger');
    confirm.click();
    await new Promise((r) => setTimeout(r));
    expect(answer).toBe(true);
  });
});
