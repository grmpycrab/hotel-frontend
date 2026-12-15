import { HttpClient, HttpParams } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { map, Observable } from 'rxjs';

import { API_BASE_URL, HOTEL_LINKS, PLATFORM_DOMAIN } from '../config/api.config';
import { ApiResponse, Paginated, PublicReview, RatingSummary } from '../models/api.models';
import {
  Availability,
  CartLine,
  PublicBooking,
  PublicBookingInput,
  PublicHotel,
  PublicRoomType,
  StaySearch,
} from '../models/public.models';

const CART_KEY = 'hotel-public-cart';

/** Public pages at a hotel subdomain's root: /, /checkout, /booking/{ref} (see public.routes.ts). */
const PUBLIC_CHILD_PATH = /^\/($|checkout$|booking\/[^/]+$)/;

interface StoredCart {
  slug: string;
  search: StaySearch;
  lines: CartLine[];
}

/**
 * Everything the public hotel page needs, in one place:
 *
 * - Which hotel: on `{slug}.{PLATFORM_DOMAIN}` (production) the slug comes
 *   from the subdomain and the page lives at `/`; anywhere else (dev) the
 *   page lives at `/h/{slug}`. Components build links with path().
 * - The read-only public API and the booking call.
 * - The cart (chosen dates + rooms), kept in sessionStorage per hotel so a
 *   sign-in round trip or a reload doesn't lose it.
 */
@Injectable({ providedIn: 'root' })
export class PublicSiteService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_BASE_URL);
  private readonly platformDomain = inject(PLATFORM_DOMAIN);
  private readonly hotelLinks = inject(HOTEL_LINKS);

  /** Slug from the host name in production, or null (dev: slug from /h/:slug). */
  readonly hostSlug: string | null = subdomainSlug(location.hostname, this.platformDomain);

  // ---- addressing -----------------------------------------------------------

  /** Whether an app path belongs to the public hotel site (rendered without the staff shell). */
  isPublicPath(path: string): boolean {
    const p = path.split(/[?#]/)[0];
    return this.hostSlug !== null
      ? PUBLIC_CHILD_PATH.test(p)
      : p === '/h' || p.startsWith('/h/');
  }

  /** App path of a public page for a slug: path('seaside', 'checkout') -> /h/seaside/checkout in dev. */
  path(slug: string, ...rest: string[]): string {
    const tail = rest.filter(Boolean).join('/');
    const base = this.hostSlug !== null ? '' : `/h/${encodeURIComponent(slug)}`;
    return `${base}/${tail}`.replace(/\/+$/, '') || '/';
  }

  /**
   * Link to a hotel's public page from anywhere (the directory, the admin's
   * "view page" button): the hotel's subdomain in production, /h/{slug} in
   * development (HOTEL_LINKS, from the environment config). Use path() for
   * in-app navigation within the page that is already open.
   */
  /**
   * A one-time hand-off code another site passed in the URL fragment
   * (#handoff=...), taken once and removed from the address bar right away
   * (before the router or analytics see it). See AuthService.handoffCode().
   */
  readonly handoffCode: string | null = takeHandoffCode();

  hotelPageUrl(slug: string, ...rest: string[]): string {
    if (this.hostSlug === slug) {
      return this.path(slug, ...rest); // already on that hotel's subdomain
    }
    const tail = rest.filter(Boolean).join('/');
    return this.hotelLinks === 'subdomain'
      ? `https://${encodeURIComponent(slug)}.${this.platformDomain}/${tail}`
      : `/h/${encodeURIComponent(slug)}${tail ? '/' + tail : ''}`;
  }


  // ---- API ------------------------------------------------------------------

  private url(slug: string, rest = ''): string {
    return `${this.api}/public/hotels/${encodeURIComponent(slug)}${rest}`;
  }

  hotel(slug: string): Observable<PublicHotel> {
    return this.http.get<ApiResponse<PublicHotel>>(this.url(slug)).pipe(map((r) => r.data));
  }

  roomTypes(slug: string): Observable<PublicRoomType[]> {
    return this.http.get<ApiResponse<PublicRoomType[]>>(this.url(slug, '/room-types')).pipe(map((r) => r.data));
  }

  availability(slug: string, search: StaySearch): Observable<Availability> {
    const params = new HttpParams()
      .set('checkin', search.checkin)
      .set('checkout', search.checkout)
      .set('guests', search.adults + search.children);
    return this.http.get<ApiResponse<Availability>>(this.url(slug, '/availability'), { params }).pipe(map((r) => r.data));
  }

  reviews(slug: string, page = 1, perPage = 5): Observable<Paginated<PublicReview>> {
    const params = new HttpParams().set('page', page).set('per_page', perPage);
    return this.http.get<ApiResponse<Paginated<PublicReview>>>(this.url(slug, '/reviews'), { params }).pipe(map((r) => r.data));
  }

  ratingSummary(slug: string): Observable<RatingSummary> {
    return this.http.get<ApiResponse<RatingSummary>>(this.url(slug, '/rating-summary')).pipe(map((r) => r.data));
  }

  book(slug: string, booking: PublicBookingInput): Observable<PublicBooking> {
    return this.http.post<ApiResponse<PublicBooking>>(this.url(slug, '/bookings'), booking).pipe(map((r) => r.data));
  }

  // ---- cart -----------------------------------------------------------------

  private readonly cart = signal<StoredCart | null>(readCart());

  /** Cart for one hotel (another hotel's cart is ignored, never shown). */
  cartFor(slug: string) {
    return computed(() => {
      const c = this.cart();
      return c && c.slug === slug ? c : null;
    });
  }

  /** Set a room type's quantity (0 removes it). A new search for other dates starts a new cart. */
  setQuantity(slug: string, search: StaySearch, line: Omit<CartLine, 'quantity'>, quantity: number): void {
    const current = this.cart();
    const same = current && current.slug === slug && sameSearch(current.search, search);
    const lines = (same ? current.lines : []).filter((l) => l.room_type_id !== line.room_type_id);
    if (quantity > 0) {
      lines.push({ ...line, quantity });
    }
    this.save(lines.length ? { slug, search, lines } : null);
  }

  /** Keep the cart only if it matches this search (dates/guests changed -> prices may differ). */
  keepIfSameSearch(slug: string, search: StaySearch): void {
    const current = this.cart();
    if (current && current.slug === slug && !sameSearch(current.search, search)) {
      this.save(null);
    }
  }

  clearCart(): void {
    this.save(null);
  }

  private save(cart: StoredCart | null): void {
    this.cart.set(cart);
    try {
      if (cart) {
        sessionStorage.setItem(CART_KEY, JSON.stringify(cart));
      } else {
        sessionStorage.removeItem(CART_KEY);
      }
    } catch {
      // storage unavailable (private mode): the in-memory cart still works
    }
  }
}

/** 'seaside' for seaside.platform.com; null for platform.com, www, localhost, IPs. */
export function subdomainSlug(hostname: string, platformDomain: string): string | null {
  const host = hostname.toLowerCase();
  const suffix = `.${platformDomain.toLowerCase()}`;
  if (!host.endsWith(suffix)) {
    return null;
  }
  const sub = host.slice(0, -suffix.length);
  return sub && sub !== 'www' && !sub.includes('.') ? sub : null;
}

function sameSearch(a: StaySearch, b: StaySearch): boolean {
  return a.checkin === b.checkin && a.checkout === b.checkout && a.adults === b.adults && a.children === b.children;
}

function readCart(): StoredCart | null {
  try {
    const raw = sessionStorage.getItem(CART_KEY);
    const cart = raw ? (JSON.parse(raw) as StoredCart) : null;
    return cart && typeof cart.slug === 'string' && Array.isArray(cart.lines) && cart.search ? cart : null;
  } catch {
    return null;
  }
}

function takeHandoffCode(): string | null {
  const match = /^#handoff=([0-9a-f]{64})$/.exec(location.hash);
  if (!match) return null;
  history.replaceState(history.state, '', location.pathname + location.search);
  return match[1];
}
