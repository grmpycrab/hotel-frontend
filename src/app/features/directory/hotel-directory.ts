import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';

import { DirectoryHotel, DirectoryResult, DirectorySort } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { DirectoryService, roundCoordinate } from '../../core/services/directory.service';
import { PublicSiteService } from '../../core/services/public-site.service';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { BRAND } from '../../core/config/brand';
import { BrandLockup } from '../../shared/ui/brand-lockup';
import { AssetPipe } from '../../shared/pipes/asset.pipe';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { ThemeService } from '../../shared/theme/theme.service';
import { Button, EmptyState, ErrorState, FilterChip, FilterChips, StarDisplay } from '../../shared/ui';

/** Amenity chips offered next to the sort chips (the most common ones). */
const AMENITY_CHIPS = 4;

const SORTS: DirectorySort[] = ['nearest', 'rating', 'price'];

/** A card's data with its display text and link worked out once, when it arrives. */
interface HotelCard extends DirectoryHotel {
  /** "Cebu · 3.2 km away" */
  place: string;
  url: string;
  /** Same app (development /h/...): a router link, no page reload. */
  internal: boolean;
}

/** Why "Near me" didn't give a position; each has its own message. */
type LocateProblem = 'denied' | 'unavailable' | 'timeout' | 'unsupported';

const LOCATE_MESSAGES: Record<LocateProblem, string> = {
  denied: "Location is turned off for this site, so we can't sort by distance. Search by city instead.",
  unavailable: "We couldn't find your location. Search by city instead.",
  timeout: 'Finding your location took too long. Try again, or search by city.',
  unsupported: "This browser can't share your location. Search by city instead.",
};

/**
 * platform.com front page: search and compare hotels, then go to the
 * chosen hotel's own public page, where rooms, rates and bookings live.
 * Innora's brand (not a hotel's accent) while open.
 *
 * The search (q, sort, amenities) is kept in the URL, so coming back from a
 * hotel page restores it. The visitor's position is not: it is asked for
 * only when they press "Near me", kept in memory, rounded to about 1 km and
 * sent with the search requests only.
 */
@Component({
  selector: 'app-hotel-directory',
  imports: [FormsModule, RouterLink, AssetPipe, MoneyPipe, IconComponent, Button, EmptyState, ErrorState, FilterChips, StarDisplay, BrandLockup],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hotel-directory.html',
  styleUrl: './hotel-directory.scss',
})
export class HotelDirectory {
  protected readonly brand = BRAND;
  private readonly directory = inject(DirectoryService);
  private readonly site = inject(PublicSiteService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly user = this.auth.user;
  protected readonly year = new Date().getFullYear();

  /** The search box; applied on submit. */
  protected query = '';
  /** The search that produced the current results (count line). */
  protected readonly searched = signal('');
  protected readonly sort = signal<DirectorySort | null>(null);
  protected readonly amenities = signal<string[]>([]);

  protected readonly near = signal<{ lat: number; lng: number } | null>(null);
  protected readonly locating = signal(false);
  protected readonly locateProblem = signal<LocateProblem | null>(null);
  protected readonly locateMessage = computed(() => {
    const problem = this.locateProblem();
    return problem ? LOCATE_MESSAGES[problem] : null;
  });

  protected readonly result = signal<DirectoryResult | null>(null);
  protected readonly hotels = signal<HotelCard[]>([]);
  /** Images (subdomain:cover / subdomain:logo) that failed to load. */
  protected readonly broken = signal<ReadonlySet<string>>(new Set());
  protected readonly loading = signal(true);
  protected readonly loadingMore = signal(false);
  protected readonly error = signal<unknown>(null);
  /** Rate limited (429): our own wording, whatever the response body says. */
  protected readonly errorText = computed(() => {
    const err = this.error();
    return err instanceof HttpErrorResponse && err.status === 429 ? 'Too many searches, try again in a moment.' : null;
  });

  protected readonly total = computed(() => this.result()?.pagination.total ?? 0);
  protected readonly hasMore = computed(() => this.hotels().length < this.total());

  protected readonly sortChips = computed<FilterChip[]>(() => [
    ...(this.near() ? [{ value: 'nearest', label: 'Nearest' }] : []),
    { value: 'rating', label: 'Top rated' },
    { value: 'price', label: 'Lowest price' },
  ]);
  protected readonly amenityChips = computed<FilterChip[]>(() => {
    const options = this.result()?.amenities ?? [];
    const chips = options.slice(0, AMENITY_CHIPS).map((a) => ({ value: a.code, label: a.name }));
    // a filter from the URL stays visible (and removable) even when it isn't a top one
    for (const code of this.amenities()) {
      if (!chips.some((c) => c.value === code)) {
        chips.push({ value: code, label: options.find((a) => a.code === code)?.name ?? code });
      }
    }
    return chips;
  });

  /** The sort chip that is on (the API's default when none was picked). */
  protected readonly sortSelected = computed(() => [this.sort() ?? (this.near() ? 'nearest' : 'rating')]);

  protected readonly countLine = computed(() => {
    const n = this.total();
    const hotels = `${n} ${n === 1 ? 'hotel' : 'hotels'}`;
    const q = this.searched();
    if (q) return `${hotels} match “${q}”`;
    if (this.near() && this.sortSelected()[0] === 'nearest') return `${hotels} near you`;
    return hotels;
  });

  private request?: Subscription;
  private page = 1;

  constructor() {
    const theme = inject(ThemeService);
    theme.setPlatformPage(true);
    inject(DestroyRef).onDestroy(() => theme.setPlatformPage(false));

    const params = this.route.snapshot.queryParamMap;
    this.query = params.get('q') ?? '';
    const sort = params.get('sort') as DirectorySort | null;
    // nearest needs a position, and positions are never in the URL
    this.sort.set(sort && SORTS.includes(sort) && sort !== 'nearest' ? sort : null);
    this.amenities.set((params.get('amenities') ?? '').split(',').filter((a) => /^[a-z0-9_]{1,40}$/.test(a)).slice(0, 5));
    this.search();
  }

  /** Run the search in the box with the current sort and filters (page 1). */
  protected search(): void {
    this.page = 1;
    this.searched.set(this.query.trim());
    this.syncUrl();
    this.load(false);
  }

  protected setSort(values: string[]): void {
    // clicking the active chip clears it: back to the default order
    this.sort.set((values[0] as DirectorySort | undefined) ?? null);
    this.search();
  }

  protected setAmenities(values: string[]): void {
    this.amenities.set(values.slice(0, 5));
    this.search();
  }

  protected clearFilters(): void {
    this.query = '';
    this.amenities.set([]);
    this.search();
  }

  protected loadMore(): void {
    this.page++;
    this.load(true);
  }

  protected retry(): void {
    this.load(this.page > 1);
  }

  /** "Near me": the only place the browser is asked for a position. */
  protected locate(): void {
    this.locateProblem.set(null);
    if (!('geolocation' in navigator)) {
      this.locateProblem.set('unsupported');
      return;
    }
    this.locating.set(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        this.locating.set(false);
        this.near.set({ lat: roundCoordinate(position.coords.latitude), lng: roundCoordinate(position.coords.longitude) });
        this.sort.set('nearest');
        this.search();
      },
      (failure) => {
        this.locating.set(false);
        this.locateProblem.set(
          failure.code === failure.PERMISSION_DENIED ? 'denied' : failure.code === failure.TIMEOUT ? 'timeout' : 'unavailable',
        );
      },
      // a coarse position is all "near me" needs; a recent one is fine
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 10 * 60_000 },
    );
  }

  /**
   * A signed-in guest going to a hotel on another site (its subdomain) takes
   * the session along with a one-time code in the URL fragment, never the
   * token. Same-site links (development /h/...) need nothing: the hotel page
   * switches the session itself (GuestAuth).
   */
  protected visit(event: MouseEvent, hotel: HotelCard): void {
    const url = hotel.url;
    if (this.auth.user()?.role !== 'guest' || !/^https?:/.test(url) || event.ctrlKey || event.metaKey || event.shiftKey) {
      return;
    }
    event.preventDefault();
    this.auth.handoffCode(hotel.subdomain).subscribe({
      next: (code) => location.assign(`${url}#handoff=${code}`),
      error: () => location.assign(url),
    });
  }

  private load(append: boolean): void {
    this.request?.unsubscribe();
    this.error.set(null);
    (append ? this.loadingMore : this.loading).set(true);

    this.request = this.directory
      .search({
        q: this.searched(),
        sort: this.sort() ?? undefined,
        amenities: this.amenities(),
        near: this.near(),
        page: this.page,
      })
      .subscribe({
        next: (result) => {
          this.result.set(result);
          const cards = result.items.map((h) => this.card(h));
          this.hotels.set(append ? [...this.hotels(), ...cards] : cards);
          this.loading.set(false);
          this.loadingMore.set(false);
        },
        error: (err: unknown) => {
          this.error.set(err);
          this.loading.set(false);
          this.loadingMore.set(false);
          if (append) this.page--;
        },
      });
  }

  protected markBroken(key: string): void {
    this.broken.update((set) => new Set(set).add(key));
  }

  private card(hotel: DirectoryHotel): HotelCard {
    const url = this.site.hotelPageUrl(hotel.subdomain);
    const place = hotel.city ?? hotel.country ?? '';
    const km = hotel.distance_km === null ? null : hotel.distance_km < 10 ? hotel.distance_km.toFixed(1) : hotel.distance_km.toLocaleString('en');
    return {
      ...hotel,
      place: km === null ? place : place ? `${place} · ${km} km away` : `${km} km away`,
      url,
      internal: url.startsWith('/'),
    };
  }

  private syncUrl(): void {
    const sort = this.sort();
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        q: this.searched() || null,
        sort: sort && sort !== 'nearest' ? sort : null,
        amenities: this.amenities().join(',') || null,
      },
      replaceUrl: true,
    });
  }
}
