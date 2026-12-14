import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { API_BASE_URL, PLATFORM_DOMAIN } from '../config/api.config';
import { ApiResponse, HotelListing } from '../models/api.models';

/**
 * Public, read-only hotel directory (platform.com). No login: the API only
 * ever returns public columns of the hotels table here.
 */
@Injectable({ providedIn: 'root' })
export class DirectoryService {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(API_BASE_URL)}/directory/hotels`;
  private readonly platformDomain = inject(PLATFORM_DOMAIN);

  search(q = '', city = ''): Observable<HotelListing[]> {
    let params = new HttpParams();
    if (q.trim()) params = params.set('q', q.trim());
    if (city.trim()) params = params.set('city', city.trim());

    return this.http.get<ApiResponse<HotelListing[]>>(this.url, { params }).pipe(map((res) => res.data));
  }

  /** Where the guest is handed off to: the hotel's own branded site. */
  hotelSiteUrl(hotel: HotelListing): string {
    return `https://${hotel.subdomain}.${this.platformDomain}/`;
  }
}
