import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { ApiResponse, Booking, BookingStatus, Paginated } from '../models/api.models';

export interface BookingQuery {
  status?: BookingStatus;
  /** stays overlapping [from, to], 'YYYY-MM-DD' */
  from?: string;
  to?: string;
  page?: number;
  per_page?: number;
}

/**
 * Bookings for the signed-in user's hotel. The API scopes everything by the
 * hotel_id in the JWT; guests only ever get their own bookings back.
 */
@Injectable({ providedIn: 'root' })
export class BookingsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(API_BASE_URL)}/bookings`;

  list(query: BookingQuery = {}): Observable<Paginated<Booking>> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    }

    return this.http
      .get<ApiResponse<Paginated<Booking>>>(this.url, { params })
      .pipe(map((res) => res.data));
  }

  get(id: number): Observable<Booking> {
    return this.http.get<ApiResponse<Booking>>(`${this.url}/${id}`).pipe(map((res) => res.data));
  }

  cancel(id: number): Observable<Booking> {
    return this.http
      .post<ApiResponse<Booking>>(`${this.url}/${id}/cancel`, {})
      .pipe(map((res) => res.data));
  }
}
