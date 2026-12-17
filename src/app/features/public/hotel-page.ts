import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Router } from '@angular/router';

import { Paginated, PublicReview, RatingSummary as Summary } from '../../core/models/api.models';
import { CartLine, PublicRoomType, RoomTypeQuote } from '../../core/models/public.models';
import { PublicSiteService } from '../../core/services/public-site.service';
import { isoDate } from '../../core/utils/dates';
import { IconComponent, iconOrDefault } from '../../shared/components/icon/icon.component';
import { PricePipe } from '../../shared/pipes/price.pipe';
import { Button, Dialogs, EmptyState, ErrorState, RatingSummary, Skeleton, StarDisplay, Stars } from '../../shared/ui';
import { addDays, cartCapacity, cartRooms, cartTotal, hotelTime, longDate, nightsBetween, PAYMENT_LABEL } from './cart';
import { CartPanel } from './cart-panel';
import { HotelGallery } from './hotel-gallery';
import { PublicHotelStore } from './public-hotel.store';
import { RoomTypeDrawer, RoomTypeDrawerData } from './room-type-drawer';
import { AssetPipe } from '../../shared/pipes/asset.pipe';

/** Room type card: the type plus its quote once dates are chosen. */
interface RoomCard {
  type: PublicRoomType;
  quote: RoomTypeQuote | null;
}

/**
 * A hotel's public page: gallery, identity, booking bar, rooms, reviews,
 * good to know, location, about; with the booking cart beside it.
 */
@Component({
  selector: 'app-hotel-page',
  imports: [FormsModule, IconComponent, PricePipe, Button, EmptyState, ErrorState, Skeleton, StarDisplay, Stars, RatingSummary, CartPanel, HotelGallery, AssetPipe],
  templateUrl: './hotel-page.html',
  styleUrl: './hotel-page.scss',
})
export class HotelPage {
  protected readonly store = inject(PublicHotelStore);
  private readonly site = inject(PublicSiteService);
  private readonly dialogs = inject(Dialogs);
  private readonly router = inject(Router);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly hotel = this.store.hotelData;
  protected readonly icon = iconOrDefault;
  protected readonly paymentLabel = (m: string) => PAYMENT_LABEL[m] ?? m;
  protected readonly longDate = longDate;
  protected readonly hotelTime = hotelTime;

  // ---- search form ----------------------------------------------------------
  protected readonly today = computed(() => isoDate(new Date(), this.hotel()?.time_zone));
  protected checkin = '';
  protected checkout = '';
  protected adults = 2;
  protected children = 0;
  protected readonly formError = signal<string | null>(null);
  protected readonly formNights = signal(0);

  /** booking bar scrolled out of view (mobile: pin it to the bottom) */
  protected readonly barPinned = signal(false);
  private readonly barSentinel = viewChild<ElementRef<HTMLElement>>('barSentinel');

  // ---- rooms ----------------------------------------------------------------
  protected readonly searched = computed(() => this.store.availability() !== null);

  protected readonly cards = computed<RoomCard[] | null>(() => {
    const types = this.store.roomTypes();
    if (types.state !== 'ready') {
      return null;
    }
    const avail = this.store.availability();
    if (avail === null) {
      return types.data.map((type) => ({ type, quote: null }));
    }
    if (avail.state !== 'ready') {
      return null;
    }
    const quotes = new Map(avail.data.room_types.map((q) => [q.room_type_id, q]));
    return types.data
      .filter((t) => (quotes.get(t.id)?.available_count ?? 0) > 0)
      .map((type) => ({ type, quote: quotes.get(type.id) ?? null }));
  });

  protected readonly cart = this.store.cart;
  protected readonly cartLines = computed(() => this.cart()?.lines ?? []);
  protected readonly inCart = (typeId: number) => this.cartLines().find((l) => l.room_type_id === typeId)?.quantity ?? 0;

  // ---- amenities ------------------------------------------------------------
  protected readonly mainAmenities = computed(() => (this.hotel()?.amenities ?? []).slice(0, 6));

  // ---- reviews --------------------------------------------------------------
  protected readonly summary = signal<Summary | null>(null);
  protected readonly reviews = signal<PublicReview[]>([]);
  protected readonly reviewsState = signal<'loading' | 'error' | 'ready'>('loading');
  protected readonly reviewPage = signal<Paginated<PublicReview>['pagination'] | null>(null);
  protected readonly moreLoading = signal(false);

  // ---- location -------------------------------------------------------------
  protected readonly mapUrl = computed<SafeResourceUrl | null>(() => {
    const loc = this.hotel()?.location;
    if (!loc || loc.latitude === null || loc.longitude === null) {
      return null;
    }
    const lat = Number(loc.latitude);
    const lon = Number(loc.longitude);
    const d = 0.01;
    const bbox = [lon - d, lat - d, lon + d, lat + d].map((n) => n.toFixed(5)).join(',');
    // OpenStreetMap's own embed page: no map library, no API key.
    return this.sanitizer.bypassSecurityTrustResourceUrl(
      `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat}%2C${lon}`,
    );
  });

  protected readonly directionsUrl = computed(() => {
    const h = this.hotel();
    if (!h) return null;
    const { latitude, longitude, address, city } = h.location;
    const destination = latitude !== null && longitude !== null ? `${latitude},${longitude}` : [h.name, address, city].filter(Boolean).join(', ');
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
  });

  protected readonly addressLine = computed(() => {
    const loc = this.hotel()?.location;
    return loc ? [loc.address, loc.city, loc.province, loc.country].filter((v, i, a) => v && a.indexOf(v) === i).join(', ') : '';
  });

  protected readonly place = computed(() => {
    const loc = this.hotel()?.location;
    return loc ? [loc.city, loc.province].filter((v, i, a) => v && a.indexOf(v) === i).join(', ') : '';
  });

  constructor() {
    const search = this.store.search();
    if (search) {
      ({ checkin: this.checkin, checkout: this.checkout, adults: this.adults, children: this.children } = search);
      this.formNights.set(nightsBetween(this.checkin, this.checkout));
    }
    this.loadReviews();

    afterNextRender(() => {
      const el = this.barSentinel()?.nativeElement;
      if (!el || typeof IntersectionObserver === 'undefined') return;
      const io = new IntersectionObserver(([e]) => this.barPinned.set(!e.isIntersecting && e.boundingClientRect.top < 0));
      io.observe(el);
      this.destroyRef.onDestroy(() => io.disconnect());
    });
  }

  // ---- booking bar ----------------------------------------------------------

  protected datesChanged(): void {
    if (this.checkin && (!this.checkout || this.checkout <= this.checkin)) {
      this.checkout = addDays(this.checkin, 1);
    }
    this.formNights.set(nightsBetween(this.checkin, this.checkout));
    this.formError.set(null);
  }

  protected checkAvailability(): void {
    const error = !this.checkin || !this.checkout
      ? 'Choose your check-in and check-out dates.'
      : this.checkin < this.today()
        ? 'Check-in cannot be in the past.'
        : this.checkout <= this.checkin
          ? 'Check-out must be after check-in.'
          : this.adults < 1
            ? 'At least one adult is needed.'
            : null;
    this.formError.set(error);
    if (error) return;

    this.store.check({ checkin: this.checkin, checkout: this.checkout, adults: +this.adults, children: +this.children });
    document.getElementById('rooms')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  protected shortDate(d: string): string {
    return new Date(d + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }

  /** Back to the search form (from the phone's bottom bar). */
  protected editSearch(): void {
    this.barSentinel()?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
    document.querySelector<HTMLInputElement>('.booking-bar input[name=checkin]')?.focus({ preventScroll: true });
  }

  protected clearSearch(): void {
    this.store.availability.set(null);
    this.store.search.set(null);
    this.site.clearCart();
  }

  // ---- rooms ----------------------------------------------------------------

  protected openRoom(card: RoomCard): void {
    const h = this.hotel();
    if (!h) return;
    const data: RoomTypeDrawerData = { type: card.type, currency: h.currency, quote: card.quote, inCart: this.inCart(card.type.id) };
    this.dialogs
      .drawer<number, RoomTypeDrawerData>(RoomTypeDrawer, data, { wide: true })
      .closed.subscribe((quantity) => {
        if (quantity === undefined || !card.quote) return;
        this.setQuantity(card, quantity);
      });
  }

  protected setQuantity(card: RoomCard, quantity: number): void {
    const q = card.quote;
    if (!q) return;
    const line: Omit<CartLine, 'quantity'> = {
      room_type_id: card.type.id,
      name: card.type.name,
      capacity: card.type.capacity,
      stay_total: q.stay_total,
      nightly_rate: q.nightly_rate,
      thumb_url: card.type.photos[0]?.thumb_url ?? null,
    };
    this.store.setQuantity(line, Math.max(0, Math.min(quantity, q.available_count)));
  }

  /** Quantity change from the cart panel; capped at what the latest quote says is left. */
  protected changeLine(line: CartLine, quantity: number): void {
    const avail = this.store.availability();
    const left = avail?.state === 'ready' ? (avail.data.room_types.find((q) => q.room_type_id === line.room_type_id)?.available_count ?? 0) : line.quantity;
    const { quantity: _old, ...rest } = line;
    this.store.setQuantity(rest, Math.max(0, Math.min(quantity, left)));
  }

  protected readonly availabilityError = computed(() => {
    const a = this.store.availability();
    return a?.state === 'error' ? a.error : null;
  });

  protected retryAvailability(): void {
    const s = this.store.search();
    if (s) this.store.check(s);
  }

  protected continueToCheckout(): void {
    void this.router.navigateByUrl(this.site.path(this.store.slug(), 'checkout'));
  }

  // ---- reviews --------------------------------------------------------------

  protected loadReviews(): void {
    const slug = this.store.slug();
    if (!slug) return;
    this.reviewsState.set('loading');
    this.site.ratingSummary(slug).subscribe({
      next: (s) => this.summary.set(s),
      error: () => this.summary.set(null),
    });
    this.site.reviews(slug, 1, 3).subscribe({
      next: (page) => {
        this.reviews.set(page.items);
        this.reviewPage.set(page.pagination);
        this.reviewsState.set('ready');
      },
      error: () => this.reviewsState.set('error'),
    });
  }

  protected moreReviews(): void {
    const p = this.reviewPage();
    if (!p || this.moreLoading()) return;
    this.moreLoading.set(true);
    this.site.reviews(this.store.slug(), p.page + 1, p.per_page).subscribe({
      next: (page) => {
        this.reviews.update((list) => [...list, ...page.items]);
        this.reviewPage.set(page.pagination);
        this.moreLoading.set(false);
      },
      error: () => this.moreLoading.set(false),
    });
  }

  // ---- cart -----------------------------------------------------------------

  protected readonly cartSummary = computed(() => {
    const lines = this.cartLines();
    const search = this.cart()?.search;
    return {
      total: cartTotal(lines),
      rooms: cartRooms(lines),
      capacity: cartCapacity(lines),
      guests: search ? search.adults + search.children : 0,
      nights: search ? nightsBetween(search.checkin, search.checkout) : 0,
    };
  });
}
