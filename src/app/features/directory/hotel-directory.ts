import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { HotelListing } from '../../core/models/api.models';
import { DirectoryService } from '../../core/services/directory.service';
import { AssetPipe } from '../../shared/pipes/asset.pipe';

/**
 * platform.com marketplace: search and compare hotels, then hand off to the
 * chosen hotel's own subdomain, where rooms, rates and bookings live.
 */
@Component({
  selector: 'app-hotel-directory',
  imports: [FormsModule, AssetPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hotel-directory.html',
  styleUrl: './hotel-directory.scss',
})
export class HotelDirectory implements OnInit {
  private readonly directory = inject(DirectoryService);

  protected query = '';
  protected readonly hotels = signal<HotelListing[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.search();
  }

  protected search(): void {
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
    return this.directory.hotelSiteUrl(hotel);
  }
}
