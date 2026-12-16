import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { HotelListing } from '../../core/models/api.models';
import { DirectoryService } from '../../core/services/directory.service';
import { AuthService } from '../../core/services/auth.service';
import { PublicSiteService } from '../../core/services/public-site.service';
import { AssetPipe } from '../../shared/pipes/asset.pipe';

/**
 * platform.com marketplace: search and compare hotels, then hand off to the
 * chosen hotel's public page, where rooms, rates and bookings live. The
 * search is kept in the URL (?q=), so coming back from a hotel page
 * restores it.
 */
@Component({
  selector: 'app-hotel-directory',
  imports: [FormsModule, AssetPipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hotel-directory.html',
  styleUrl: './hotel-directory.scss',
})
export class HotelDirectory implements OnInit {
  private readonly directory = inject(DirectoryService);
  private readonly site = inject(PublicSiteService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected query = this.route.snapshot.queryParamMap.get('q') ?? '';
  protected readonly hotels = signal<HotelListing[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.search();
  }

  protected search(): void {
    const q = this.query.trim();
    void this.router.navigate([], { relativeTo: this.route, queryParams: { q: q || null }, replaceUrl: true });

    this.loading.set(true);
    this.error.set(null);

    this.directory.search(this.query).subscribe({
      next: (hotels) => {
        this.hotels.set(hotels);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Could not load hotels. Please try again.');
        this.loading.set(false);
      },
    });
  }

  protected siteUrl(hotel: HotelListing): string {
    return this.site.hotelPageUrl(hotel.subdomain);
  }

  /**
   * A signed-in guest going to a hotel on another site (its subdomain) takes
   * the session along with a one-time code in the URL fragment, never the
   * token. Same-site links (development /h/...) need nothing: the hotel page
   * switches the session itself (GuestAuth).
   */
  protected visit(event: MouseEvent, hotel: HotelListing): void {
    const url = this.siteUrl(hotel);
    if (this.auth.user()?.role !== 'guest' || !/^https?:/.test(url) || event.ctrlKey || event.metaKey || event.shiftKey) {
      return;
    }
    event.preventDefault();
    this.auth.handoffCode(hotel.subdomain).subscribe({
      next: (code) => location.assign(`${url}#handoff=${code}`),
      error: () => location.assign(url),
    });
  }
}
