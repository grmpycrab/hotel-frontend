import { Component, computed, ElementRef, inject, input, model, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { addDaysIso, daysBetween, shortDay } from '../../core/utils/dates';
import { IconComponent } from '../components/icon/icon.component';
import { Control, Field } from './field';

/**
 * One field for a stay: shows "Today, Dec 16 → Dec 17" and the number of
 * nights; opens a small panel with the check-in and check-out dates.
 * Check-out moves along when check-in reaches it.
 *   <app-date-range label="Stay" [today]="today" [(checkIn)]="in" [(checkOut)]="out" />
 */
@Component({
  selector: 'app-date-range',
  imports: [FormsModule, IconComponent, Field, Control],
  template: `
    <app-field [label]="label()" [helper]="nightsText()" [error]="error()">
      <button
        #trigger
        appControl
        type="button"
        class="trigger"
        aria-haspopup="dialog"
        [attr.aria-expanded]="open()"
        (click)="toggle()"
      >
        <span>{{ text() }}</span>
        <app-icon name="calendar" />
      </button>
    </app-field>
    @if (open()) {
      <div class="pop" role="dialog" [attr.aria-label]="label() + ' dates'" (keydown.escape)="close(true)">
        <label>
          <span>Check-in</span>
          <input #first type="date" class="control" [min]="today()" [ngModel]="checkIn()" (ngModelChange)="setIn($event)" />
        </label>
        <label>
          <span>Check-out</span>
          <input type="date" class="control" [min]="minOut()" [ngModel]="checkOut()" (ngModelChange)="setOut($event)" />
        </label>
        <div class="pop-foot">
          <span>{{ nightsText() }}</span>
          <button type="button" class="done" (click)="close(true)">Done</button>
        </div>
      </div>
    }
  `,
  styles: `
    :host { position: relative; display: block; }
    .trigger {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
      text-align: left;
      cursor: pointer;
    }
    .trigger app-icon { color: var(--text-muted); }
    .pop {
      position: absolute;
      z-index: var(--z-popover);
      top: calc(100% - 1.25rem);
      left: 0;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--space-3);
      width: min(24rem, calc(100vw - 2rem));
      padding: var(--space-4);
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
      box-shadow: var(--shadow-lg);
    }
    label { display: grid; gap: var(--space-1); }
    label span { font-size: var(--text-sm); font-weight: var(--weight-medium); color: var(--text-secondary); }
    .control {
      min-height: 2.5rem;
      padding: var(--space-2);
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-control);
      background: var(--surface);
      color: var(--text);
      font: inherit;
      font-size: var(--text-sm);
    }
    .control:focus { outline: none; border-color: var(--primary); box-shadow: var(--focus-ring); }
    .pop-foot {
      grid-column: 1 / -1;
      display: flex;
      align-items: center;
      justify-content: space-between;
      color: var(--text-muted);
      font: var(--type-meta);
    }
    .done {
      min-height: 2.25rem;
      padding: 0 var(--space-4);
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-control);
      background: var(--surface);
      color: var(--text);
      font: inherit;
      font-weight: var(--weight-medium);
      cursor: pointer;
    }
    .done:focus-visible { outline: none; box-shadow: var(--focus-ring); }
  `,
  host: { '(document:pointerdown)': 'outside($event)' },
})
export class DateRange {
  readonly label = input('Stay');
  readonly today = input.required<string>();
  readonly error = input<string | null | undefined>(null);
  readonly checkIn = model.required<string>();
  readonly checkOut = model.required<string>();

  protected readonly open = signal(false);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly trigger = viewChild<ElementRef<HTMLButtonElement>>('trigger');
  private readonly first = viewChild<ElementRef<HTMLInputElement>>('first');

  protected readonly nights = computed(() => Math.max(0, daysBetween(this.checkIn(), this.checkOut()) || 0));
  protected readonly nightsText = computed(() => (this.nights() === 1 ? '1 night' : `${this.nights()} nights`));
  protected readonly minOut = computed(() => addDaysIso(this.checkIn() || this.today(), 1));
  protected readonly text = computed(() => `${shortDay(this.checkIn(), this.today())} → ${shortDay(this.checkOut(), this.today())}`);

  protected toggle(): void {
    if (this.open()) return this.close(false);
    this.open.set(true);
    setTimeout(() => this.first()?.nativeElement.focus());
  }

  protected close(refocus: boolean): void {
    this.open.set(false);
    if (refocus) this.trigger()?.nativeElement.focus();
  }

  protected outside(event: Event): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.open.set(false);
  }

  protected setIn(value: string): void {
    if (!value) return;
    this.checkIn.set(value);
    if (this.checkOut() <= value) this.checkOut.set(addDaysIso(value, 1));
  }

  protected setOut(value: string): void {
    if (value && value > this.checkIn()) this.checkOut.set(value);
  }
}
