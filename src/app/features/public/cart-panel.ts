import { Component, computed, input, output, signal } from '@angular/core';

import { CartLine } from '../../core/models/public.models';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { PricePipe } from '../../shared/pipes/price.pipe';
import { Button } from '../../shared/ui';
import { lineTotal } from './cart';

export interface CartSummary {
  total: string;
  rooms: number;
  capacity: number;
  guests: number;
  nights: number;
}

/**
 * The booking cart: a sticky side panel on wide screens; on phones a bar
 * pinned to the bottom that expands into a sheet.
 */
@Component({
  selector: 'app-cart-panel',
  imports: [IconComponent, PricePipe, Button],
  template: `
    <aside class="cart" [class.empty]="!lines().length" [class.open]="sheetOpen()" aria-labelledby="cart-title">
      <div class="cart-bar">
        <button
          type="button"
          class="cart-toggle"
          [attr.aria-expanded]="sheetOpen()"
          aria-controls="cart-body"
          (click)="sheetOpen.set(!sheetOpen())"
        >
          <span>
            @if (lines().length) {
              {{ summary().rooms }} {{ summary().rooms === 1 ? 'room' : 'rooms' }} ·
              <strong>{{ summary().total | price: currency() }}</strong>
            } @else {
              Your booking
            }
          </span>
          <app-icon [name]="sheetOpen() ? 'chevronDown' : 'chevronUp'" />
        </button>
        @if (lines().length) {
          <button appButton type="button" [disabled]="short()" (click)="continue.emit()">Continue</button>
        }
      </div>

      <div id="cart-body" class="cart-body">
        <h2 id="cart-title">Your booking</h2>
        @if (!lines().length) {
          <p class="muted">
            {{ searched() ? 'Add a room to start your booking.' : 'Choose your dates to see prices and add rooms.' }}
          </p>
        } @else {
          <p class="stay">{{ summary().nights }} {{ summary().nights === 1 ? 'night' : 'nights' }} · {{ summary().guests }} {{ summary().guests === 1 ? 'guest' : 'guests' }}</p>
          <ul class="lines">
            @for (l of lines(); track l.room_type_id) {
              <li>
                <div class="line-head">
                  <span class="name">{{ l.quantity }} × {{ l.name }}</span>
                  <span>{{ lineTotal(l) | price: currency() }}</span>
                </div>
                <div class="line-actions">
                  <div class="stepper" role="group" [attr.aria-label]="l.name + ' rooms'">
                    <button type="button" [attr.aria-label]="'One ' + l.name + ' fewer'" (click)="quantity.emit({ line: l, quantity: l.quantity - 1 })">
                      <app-icon name="minus" />
                    </button>
                    <output aria-live="polite">{{ l.quantity }}</output>
                    <button type="button" [attr.aria-label]="'One ' + l.name + ' more'" (click)="quantity.emit({ line: l, quantity: l.quantity + 1 })">
                      <app-icon name="plus" />
                    </button>
                  </div>
                  <button type="button" class="link remove" (click)="quantity.emit({ line: l, quantity: 0 })">
                    Remove<span class="sr-only"> {{ l.name }}</span>
                  </button>
                </div>
              </li>
            }
          </ul>
          <p class="total"><span>Total</span><strong>{{ summary().total | price: currency() }}</strong></p>
          @if (short()) {
            <p class="warn" role="status">
              <app-icon name="users" /> These rooms sleep {{ summary().capacity }}; you're {{ summary().guests }}. Add a room to continue.
            </p>
          }
          <button appButton type="button" class="continue" [disabled]="short()" (click)="continue.emit()">Continue</button>
          <p class="note">You won't pay now. The hotel confirms your booking.</p>
        }
      </div>
    </aside>
  `,
  styleUrl: './cart-panel.scss',
})
export class CartPanel {
  readonly lines = input.required<CartLine[]>();
  readonly currency = input.required<string>();
  readonly summary = input.required<CartSummary>();
  readonly searched = input(false);

  readonly quantity = output<{ line: CartLine; quantity: number }>();
  readonly continue = output<void>();

  protected readonly sheetOpen = signal(false);
  protected readonly short = computed(() => this.lines().length > 0 && this.summary().capacity < this.summary().guests);

  protected readonly lineTotal = lineTotal;
}
