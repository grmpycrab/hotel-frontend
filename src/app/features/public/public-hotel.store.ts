import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Subscription } from 'rxjs';

import { Availability, CartLine, PublicHotel, PublicRoomType, StaySearch } from '../../core/models/public.models';
import { PublicSiteService } from '../../core/services/public-site.service';
import { ThemeService } from '../../shared/theme/theme.service';

/** Load state of one piece of the page: every section renders all four. */
export type Load<T> =
  | { state: 'loading' }
  | { state: 'error'; error: unknown }
  | { state: 'ready'; data: T };

/**
 * State of one hotel's public site, shared by the layout, hotel page and
 * checkout (provided by PublicLayout, so it lives as long as that hotel's
 * pages are open). Applies the hotel's accent colour while it lives.
 */
@Injectable()
export class PublicHotelStore {
  private readonly site = inject(PublicSiteService);
  private readonly theme = inject(ThemeService);

  readonly slug = signal('');
  readonly hotel = signal<Load<PublicHotel>>({ state: 'loading' });
  readonly roomTypes = signal<Load<PublicRoomType[]>>({ state: 'loading' });
  /** null until the guest searches; then the quote for those dates. */
  readonly availability = signal<Load<Availability> | null>(null);
  readonly search = signal<StaySearch | null>(null);

  /** true when the hotel is unknown, hidden or its page is off (API 404) */
  readonly notFound = computed(() => {
    const h = this.hotel();
    return h.state === 'error' && h.error instanceof HttpErrorResponse && h.error.status === 404;
  });

  readonly hotelError = computed(() => {
    const h = this.hotel();
    return h.state === 'error' ? h.error : null;
  });

  readonly hotelData = computed(() => {
    const h = this.hotel();
    return h.state === 'ready' ? h.data : null;
  });

  readonly cart = computed(() => this.site.cartFor(this.slug())());

  private subs: Subscription[] = [];
  private quote?: Subscription;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.subs.forEach((s) => s.unsubscribe());
      this.quote?.unsubscribe();
      this.theme.leaveHotelPage();
    });
  }

  /** Load a hotel (no-op when it is already loaded). */
  open(slug: string): void {
    slug = slug.toLowerCase();
    if (slug === this.slug() && this.hotel().state !== 'error') {
      return;
    }
    this.slug.set(slug);
    // a hotel screen from the start: no platform indigo while it loads
    this.theme.enterHotelPage(null);
    this.availability.set(null);
    this.restoreSearch();
    this.loadHotel();
    this.loadRoomTypes();
  }

  loadHotel(): void {
    this.hotel.set({ state: 'loading' });
    this.subs.push(
      this.site.hotel(this.slug()).subscribe({
        next: (data) => {
          this.hotel.set({ state: 'ready', data });
          this.theme.enterHotelPage(data.accent_color);
        },
        error: (error: unknown) => this.hotel.set({ state: 'error', error }),
      }),
    );
  }

  loadRoomTypes(): void {
    this.roomTypes.set({ state: 'loading' });
    this.subs.push(
      this.site.roomTypes(this.slug()).subscribe({
        next: (data) => this.roomTypes.set({ state: 'ready', data }),
        error: (error: unknown) => this.roomTypes.set({ state: 'error', error }),
      }),
    );
  }

  /** Quote the stay; keeps the cart only if it was for this same search. */
  check(search: StaySearch): void {
    this.search.set(search);
    this.site.keepIfSameSearch(this.slug(), search);
    this.availability.set({ state: 'loading' });
    this.quote?.unsubscribe(); // a newer search wins over a slower older one
    this.quote = this.site.availability(this.slug(), search).subscribe({
      next: (data) => {
        this.availability.set({ state: 'ready', data });
        this.syncCart(search, data);
      },
      error: (error: unknown) => this.availability.set({ state: 'error', error }),
    });
  }

  /** Quote the current search again (after a booking, or a sold-out / price-changed refusal). */
  refreshAvailability(): void {
    const search = this.search();
    if (search) {
      this.check(search);
    }
  }

  /**
   * Bring the cart in line with a fresh quote: current prices, and no more
   * rooms of a type than are left (0 left removes the line).
   */
  private syncCart(search: StaySearch, data: Availability): void {
    const cart = this.site.cartFor(this.slug())();
    if (!cart) return;
    const quotes = new Map(data.room_types.map((q) => [q.room_type_id, q]));
    for (const { quantity, ...line } of cart.lines) {
      const q = quotes.get(line.room_type_id);
      const capped = Math.min(quantity, q?.available_count ?? 0);
      if (!q || capped !== quantity || q.stay_total !== line.stay_total) {
        this.site.setQuantity(this.slug(), search, { ...line, stay_total: q?.stay_total ?? line.stay_total, nightly_rate: q?.nightly_rate ?? line.nightly_rate }, capped);
      }
    }
  }

  setQuantity(line: Omit<CartLine, 'quantity'>, quantity: number): void {
    const search = this.search();
    if (search) {
      this.site.setQuantity(this.slug(), search, line, quantity);
    }
  }

  /** After a reload or sign-in: re-run the cart's search so prices and counts are fresh. */
  private restoreSearch(): void {
    const cart = this.site.cartFor(this.slug())();
    if (cart) {
      this.check(cart.search);
    } else {
      this.search.set(null);
    }
  }
}
