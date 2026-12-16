import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import {
  ApiResponse,
  BalanceReason,
  Booking,
  BookingStatus,
  OutstandingPage,
  Paginated,
  PaymentMethod,
  PaymentSummary,
  PaymentType,
  Stay,
} from '../models/api.models';
import { toParams } from './http-params';

export interface BookingQuery {
  status?: BookingStatus;
  /** stays overlapping [from, to], 'YYYY-MM-DD' */
  from?: string;
  to?: string;
  /** day filters, 'YYYY-MM-DD' (done by the API):
   *  arriving: check-in that day, not yet arrived;
   *  departing: check-out that day, still checked in;
   *  in_house: arriving, staying or leaving that day (not cancelled or no-show) */
  arriving?: string;
  departing?: string;
  in_house?: string;
  /** check-in before that day, check-out after, not checked in yet */
  overdue?: string;
  /** upcoming: open bookings, soonest check-in first; past: checked out, cancelled, no-show */
  when?: 'upcoming' | 'past';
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

export interface CheckOutWithBalance {
  with_balance: true;
  reason: BalanceReason;
  note?: string;
  expected_payment_date?: string;
}

export interface NewPayment {
  amount: string;
  method: PaymentMethod;
  type: PaymentType;
  reference_no?: string;
}

/** Status-changing actions, keyed by the URL segment the API uses. */
export interface BookingCounts {
  all: number;
  today: number;
  arriving: number;
  in_house: number;
  departing: number;
  pending: number;
  /** should have arrived before today, not checked in yet */
  overdue: number;
}

export type BookingAction = 'cancel' | 'confirm' | 'check-in' | 'check-out' | 'no-show';

/**
 * Bookings for the signed-in user's hotel. The API scopes everything by the
 * hotel_id in the JWT; guests only ever get their own bookings back.
 */
@Injectable({ providedIn: 'root' })
export class BookingsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(API_BASE_URL)}/bookings`;

  /** how many bookings each booking-list chip would show (own bookings for a guest) */
  counts(): Observable<BookingCounts> {
    return this.http.get<ApiResponse<BookingCounts>>(`${this.url}/counts`).pipe(map((res) => res.data));
  }

  /** Stays touching [from, to] (at most 62 days), slim: for the timeline and room board. Staff only. */
  calendar(from: string, to: string): Observable<Stay[]> {
    return this.http
      .get<ApiResponse<Stay[]>>(`${this.url}/calendar`, { params: { from, to } })
      .pipe(map((res) => res.data));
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

  /**
   * Check out. Money still owed: pass `payment` to collect it first (same
   * request), or `withBalance` to leave it owed with a reason.
   */
  checkOut(
    id: number,
    body: { payment?: { amount: string; method: PaymentMethod; reference_no?: string } } | CheckOutWithBalance = {},
  ): Observable<Booking> {
    return this.http.post<ApiResponse<Booking>>(`${this.url}/${id}/check-out`, body).pipe(map((res) => res.data));
  }

  /** Checked-out bookings with money owed or a refund due (accounting, hotel admin). */
  outstanding(page = 1, perPage = 50): Observable<OutstandingPage> {
    return this.http
      .get<ApiResponse<OutstandingPage>>(`${this.url}/outstanding`, { params: { page, per_page: perPage } })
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
