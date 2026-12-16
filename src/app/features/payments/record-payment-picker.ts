import { DatePipe } from '@angular/common';
import { DialogRef } from '@angular/cdk/dialog';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { Booking } from '../../core/models/api.models';
import { BookingsService } from '../../core/services/bookings.service';
import { TenantService } from '../../core/services/tenant.service';
import { Button, Control, Drawer, Field, friendlyError, StatusPill } from '../../shared/ui';

/**
 * "Record payment" from the Payments page or the dashboard: payments belong
 * to a booking, so pick one (by number, or a guest in house today) and go to
 * its payment form (booking detail, #payment). Recording itself, and who may
 * do it, stays with booking detail and the API.
 */
@Component({
  selector: 'app-record-payment-picker',
  imports: [DatePipe, FormsModule, Button, Control, Drawer, Field, StatusPill],
  template: `
    <app-drawer title="Record payment">
      <form class="find" (ngSubmit)="find()">
        <app-field label="Booking number" [error]="error()">
          <input appControl name="number" inputmode="numeric" autocomplete="off" placeholder="e.g. 202053" [(ngModel)]="number" />
        </app-field>
        <button appButton type="submit" [loading]="finding()">Open</button>
      </form>

      <h3>In house today</h3>
      @if (inHouse(); as list) {
        @if (list.length) {
          <ul>
            @for (b of list; track b.id) {
              <li>
                <button type="button" class="pick" (click)="open(b.id)">
                  <span class="who">{{ b.guest_name }} <span class="muted">#{{ b.id }}</span></span>
                  <span class="muted">{{ b.check_in | date: 'MMM d' }} – {{ b.check_out | date: 'MMM d' }}</span>
                  <app-status-pill [status]="b.status" />
                </button>
              </li>
            }
          </ul>
        } @else {
          <p class="muted">No guests in house today.</p>
        }
      } @else {
        <p class="muted">Loading…</p>
      }
    </app-drawer>
  `,
  styles: `
    .find {
      display: flex;
      align-items: flex-end;
      gap: var(--space-2);
    }
    .find app-field {
      flex: 1;
    }
    h3 {
      margin: var(--space-6) 0 var(--space-2);
      color: var(--text-secondary);
      font-size: var(--text-sm);
      font-weight: var(--weight-strong);
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .pick {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: var(--space-1) var(--space-3);
      width: 100%;
      padding: var(--space-3);
      border: none;
      border-bottom: 1px solid var(--border);
      background: none;
      color: var(--text);
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .pick:hover {
      background: var(--surface-muted);
    }
    .pick:focus-visible {
      outline: none;
      box-shadow: var(--focus-ring);
    }
    .pick app-status-pill {
      grid-row: 1 / span 2;
      grid-column: 2;
      align-self: center;
    }
    .who {
      font-weight: var(--weight-strong);
    }
    .muted {
      color: var(--text-secondary);
      font-size: var(--text-sm);
      font-weight: normal;
    }
  `,
})
export class RecordPaymentPicker implements OnInit {
  private readonly bookings = inject(BookingsService);
  private readonly router = inject(Router);
  private readonly ref = inject(DialogRef);
  private readonly today = inject(TenantService).today();

  protected number = '';
  protected readonly finding = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly inHouse = signal<Booking[] | null>(null);

  ngOnInit(): void {
    this.bookings.list({ in_house: this.today, per_page: 50 }).subscribe({
      next: (page) => this.inHouse.set(page.items),
      error: () => this.inHouse.set([]),
    });
  }

  protected find(): void {
    const id = Number(String(this.number).trim().replace(/^#/, ''));
    if (!Number.isInteger(id) || id <= 0) {
      this.error.set('Enter a booking number.');
      return;
    }
    this.error.set(null);
    this.finding.set(true);
    this.bookings.get(id).subscribe({
      next: (b) => this.open(b.id),
      error: (err: unknown) => {
        this.finding.set(false);
        this.error.set((err as { status?: number })?.status === 404 ? `No booking #${id}.` : friendlyError(err));
      },
    });
  }

  protected open(id: number): void {
    this.ref.close();
    void this.router.navigate(['/bookings', id], { fragment: 'payment' });
  }
}
