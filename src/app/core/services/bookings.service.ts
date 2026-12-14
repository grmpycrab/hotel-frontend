import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { forkJoin, map, Observable, of, switchMap } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import {
  ApiResponse,
  Booking,
  BookingStatus,
  Paginated,
  PaymentMethod,
  PaymentSummary,
  PaymentType,
} from '../models/api.models';
import { toParams } from './http-params';

export interface BookingQuery {
  status?: BookingStatus;
  /** stays overlapping [from, to], 'YYYY-MM-DD' */
  from?: string;
  to?: string;
  page?: number;
  per_page?: number;
}

export interface NewBooking {
  rooms: number[];
  check_in: string;
  check_out: string;
  adults: number;
  children?: number;
  notes?: string;
  /** staff only: an existing guest ... */
  guest_id?: number;
  /** ... or a new one */
  guest?: { name: string; email?: string; phone?: string; id_number?: string };
}

export interface NewPayment {
  amount: string;
  method: PaymentMethod;
  type: PaymentType;
  reference_no?: string;
}

/** Status-changing actions, keyed by the URL segment the API uses. */
export type BookingAction = 'cancel' | 'confirm' | 'check-in' | 'check-out' | 'no-show';

/**
 * Bookings for the signed-in user's hotel. The API scopes everything by the
 * hotel_id in the JWT; guests only ever get their own bookings back.
 */
@Injectable({ providedIn: 'root' })
export class BookingsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(API_BASE_URL)}/bookings`;

  /** Every matching booking: fetches the remaining pages (100 each) in parallel. */
  listAll(query: Omit<BookingQuery, 'page' | 'per_page'> = {}): Observable<Booking[]> {
    const perPage = 100;
    return this.list({ ...query, per_page: perPage }).pipe(
      switchMap((first) => {
        const pages = Math.ceil(first.pagination.total / perPage);
        if (pages <= 1) return of(first.items);
        const rest = Array.from({ length: pages - 1 }, (_, i) => this.list({ ...query, page: i + 2, per_page: perPage }));
        return forkJoin(rest).pipe(map((more) => first.items.concat(...more.map((p) => p.items))));
      }),
    );
  }

  list(query: BookingQuery = {}): Observable<Paginated<Booking>> {
    return this.http
      .get<ApiResponse<Paginated<Booking>>>(this.url, { params: toParams(query) })
      .pipe(map((res) => res.data));
  }

  get(id: number): Observable<Booking> {
    return this.http.get<ApiResponse<Booking>>(`${this.url}/${id}`).pipe(map((res) => res.data));
  }

  create(booking: NewBooking): Observable<Booking> {
    return this.http.post<ApiResponse<Booking>>(this.url, booking).pipe(map((res) => res.data));
  }

  cancel(id: number): Observable<Booking> {
    return this.act(id, 'cancel');
  }

  act(id: number, action: BookingAction): Observable<Booking> {
    return this.http
      .post<ApiResponse<Booking>>(`${this.url}/${id}/${action}`, {})
      .pipe(map((res) => res.data));
  }

  payments(id: number): Observable<PaymentSummary> {
    return this.http
      .get<ApiResponse<PaymentSummary>>(`${this.url}/${id}/payments`)
      .pipe(map((res) => res.data));
  }

  recordPayment(id: number, payment: NewPayment): Observable<PaymentSummary> {
    return this.http
      .post<ApiResponse<PaymentSummary>>(`${this.url}/${id}/payments`, payment)
      .pipe(map((res) => res.data));
  }
}
