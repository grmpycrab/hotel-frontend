import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { ApiResponse, DirectoryResult, DirectorySearch } from '../models/api.models';

/** Two decimals of a degree: about 1 km, enough for "near me" and no more. */
export function roundCoordinate(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Public, read-only hotel directory (platform.com). No login: the API only
 * returns what a hotel card shows.
 */
@Injectable({ providedIn: 'root' })
export class DirectoryService {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(API_BASE_URL)}/directory/hotels`;

  search(search: DirectorySearch = {}): Observable<DirectoryResult> {
    let params = new HttpParams();
    const q = search.q?.trim();
    if (q) params = params.set('q', q);
    if (search.sort) params = params.set('sort', search.sort);
    if (search.amenities?.length) params = params.set('amenities', search.amenities.join(','));
    if (search.near) {
      // rounded again here so no caller can send a precise position
      params = params.set('lat', roundCoordinate(search.near.lat)).set('lng', roundCoordinate(search.near.lng));
    }
    if (search.page && search.page > 1) params = params.set('page', search.page);

    return this.http.get<ApiResponse<DirectoryResult>>(this.url, { params }).pipe(map((res) => res.data));
  }
}
