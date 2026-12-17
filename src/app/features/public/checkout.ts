import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { AuthService } from '../../core/services/auth.service';
import { PublicSiteService } from '../../core/services/public-site.service';
import { apiErrorMessage } from '../../core/utils/api-error';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { PricePipe } from '../../shared/pipes/price.pipe';
import { Button, Control, Field } from '../../shared/ui';
import { cartCapacity, cartRooms, cartTotal, hotelTime, lineTotal, longDate, nightsBetween, PAYMENT_CONFIRMED, PAYMENT_HELP, PAYMENT_LABEL } from './cart';
import { GuestAuth } from './guest-auth';
import { PublicHotelStore } from './public-hotel.store';
import { rememberBooking } from './confirmation';
import { AssetPipe } from '../../shared/pipes/asset.pipe';
import { noIndexWhileShown } from './public-layout';

type Step = 'rooms' | 'guest' | 'payment';

const STEPS: { id: Step; label: string }[] = [
  { id: 'rooms', label: 'Rooms' },
  { id: 'guest', label: 'Guest details' },
  { id: 'payment', label: 'Payment' },
];

/**
 * Checkout: Rooms -> Guest details (sign in / up) -> Payment -> Confirmation.
 * The cart (sessionStorage) survives sign-in. The server re-prices the stay
 * and re-checks availability; a changed price or sold-out room comes back
 * as 409 and is shown here with a way back to the rooms.
 */
@Component({
  selector: 'app-checkout',
  imports: [FormsModule, IconComponent, PricePipe, Button, Field, Control, GuestAuth, AssetPipe],
  templateUrl: './checkout.html',
  styleUrl: './checkout.scss',
})
export class Checkout {
  protected readonly store = inject(PublicHotelStore);
  private readonly site = inject(PublicSiteService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly steps = STEPS;
  protected readonly step = signal<Step>('rooms');
  protected readonly stepIndex = computed(() => STEPS.findIndex((s) => s.id === this.step()));

  protected readonly hotel = this.store.hotelData;
  protected readonly cart = this.store.cart;
  protected readonly lines = computed(() => this.cart()?.lines ?? []);
  protected readonly search = computed(() => this.cart()?.search ?? null);
  protected readonly total = computed(() => cartTotal(this.lines()));
  protected readonly nights = computed(() => {
    const s = this.search();
    return s ? nightsBetween(s.checkin, s.checkout) : 0;
  });
  protected readonly guests = computed(() => {
    const s = this.search();
    return s ? s.adults + s.children : 0;
  });
  protected readonly capacity = computed(() => cartCapacity(this.lines()));
  protected readonly short = computed(() => this.capacity() < this.guests());
  protected readonly rooms = computed(() => cartRooms(this.lines()));
  protected readonly lineTotal = lineTotal;
  protected readonly longDate = longDate;
  protected readonly hotelTime = hotelTime;
  protected readonly paymentLabel = (m: string) => PAYMENT_LABEL[m] ?? m;
  protected readonly paymentHelp = (m: string) => PAYMENT_HELP[m] ?? '';
  protected readonly paymentConfirmed = (m: string) => PAYMENT_CONFIRMED[m] ?? `You’ll pay by ${PAYMENT_LABEL[m] ?? m}`;
  /** what the hotel accepts (the API always sends at least one) */
  protected readonly methods = computed(() => this.hotel()?.payment_methods ?? []);
  /** Continue was pressed on the rooms step: only then is the capacity problem an error */
  protected readonly roomsTried = signal(false);

  /** The signed-in guest, only when the account belongs to this hotel. */
  protected readonly guest = computed(() => {
    const user = this.auth.user();
    return user && user.role === 'guest' && user.hotel_slug === this.store.slug() ? user : null;
  });

  protected specialRequests = '';
  protected paymentMethod = '';
  protected readonly paymentError = signal<string | null>(null);
  protected readonly submitting = signal(false);
  /** Booking refused: sold out / price changed (409) or another error. */
  protected readonly failure = signal<{ message: string; detail: string | null; soldOut: boolean; newTotal: string | null } | null>(null);

  private readonly heading = viewChild<ElementRef<HTMLElement>>('stepHeading');

  constructor() {
    noIndexWhileShown();
    // Move focus to the step heading when the step changes (screen readers hear the new step).
    effect(() => {
      this.step();
      queueMicrotask(() => this.heading()?.nativeElement.focus());
    });
    // one method: it is chosen for the guest (shown as a confirmed line, not a choice);
    // a method the hotel no longer takes is dropped
    effect(() => {
      const methods = this.methods();
      if (methods.length === 1) {
        this.paymentMethod = methods[0];
      } else if (this.paymentMethod && !methods.includes(this.paymentMethod)) {
        this.paymentMethod = '';
      }
    });
  }

  protected go(step: Step): void {
    if (STEPS.findIndex((s) => s.id === step) <= this.stepIndex()) {
      this.step.set(step);
    }
  }

  protected next(): void {
    if (this.step() === 'rooms') this.roomsTried.set(true);
    if (this.step() === 'rooms' && !this.short() && this.lines().length) {
      this.step.set('guest');
    } else if (this.step() === 'guest' && this.guest()) {
      this.step.set('payment');
    }
  }

  protected backToRooms(): void {
    void this.router.navigateByUrl(this.site.path(this.store.slug()) + '#rooms');
  }

  protected signOutAndSwitch(): void {
    this.auth.logout();
  }

  protected submit(): void {
    const h = this.hotel();
    const s = this.search();
    if (!h || !s || !this.lines().length) return;
    if (!this.paymentMethod) {
      this.paymentError.set('Choose how you will pay.');
      return;
    }
    this.paymentError.set(null);
    this.failure.set(null);
    this.submitting.set(true);

    this.site
      .book(h.slug, {
        check_in: s.checkin,
        check_out: s.checkout,
        adults: s.adults,
        children: s.children,
        rooms: this.lines().map((l) => ({ room_type_id: l.room_type_id, quantity: l.quantity })),
        special_requests: this.specialRequests.trim() || null,
        payment_method: this.paymentMethod,
        expected_total: this.total(),
      })
      .subscribe({
        next: (booking) => {
          this.submitting.set(false);
          rememberBooking(booking);
          this.site.clearCart();
          this.store.refreshAvailability();
          void this.router.navigateByUrl(this.site.path(h.slug, `booking/${encodeURIComponent(booking.reference)}`));
        },
        error: (err: unknown) => {
          this.submitting.set(false);
          const conflict = err instanceof HttpErrorResponse && err.status === 409;
          const errors = err instanceof HttpErrorResponse ? (err.error?.errors ?? {}) : {};
          this.failure.set({
            message: apiErrorMessage(err, 'We couldn’t complete your booking. Please try again.'),
            detail: typeof errors.rooms === 'string' ? errors.rooms : null,
            soldOut: conflict && !errors.expected_total,
            newTotal: conflict && typeof errors.total === 'string' ? errors.total : null,
          });
          if (conflict) {
            this.store.refreshAvailability(); // fresh prices / counts into the cart
          }
          if (err instanceof HttpErrorResponse && err.status === 401) {
            this.step.set('guest'); // session expired: sign in again, the cart is kept
          }
        },
      });
  }
}
