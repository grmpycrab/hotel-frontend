import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import {
  AdminReview,
  ApiResponse,
  GuestReview,
  HotelReview,
  Paginated,
  PendingReview,
  PublicReview,
  RatingSummary,
  ReviewScores,
} from '../models/api.models';
import { toParams } from './http-params';

export interface ReviewInput extends ReviewScores {
  comment?: string | null;
}

export interface HotelReviewQuery {
  rating?: number;
  replied?: 'yes' | 'no';
  from?: string;
  to?: string;
  page?: number;
  per_page?: number;
}

/** Guest reviews: writing them (guests), reading and replying (hotel), moderating (super admin). */
@Injectable({ providedIn: 'root' })
export class ReviewsService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_BASE_URL);

  // --- guest
  pending(): Observable<PendingReview[]> {
    return this.http.get<ApiResponse<PendingReview[]>>(`${this.api}/guest/reviews/pending`).pipe(map((r) => r.data));
  }

  mine(): Observable<GuestReview[]> {
    return this.http.get<ApiResponse<GuestReview[]>>(`${this.api}/guest/reviews`).pipe(map((r) => r.data));
  }

  create(bookingId: number, review: ReviewInput): Observable<GuestReview> {
    return this.http
      .post<ApiResponse<GuestReview>>(`${this.api}/guest/bookings/${bookingId}/review`, review)
      .pipe(map((r) => r.data));
  }

  // --- public (no sign-in)
  publicList(hotelId: number, page = 1, perPage = 10): Observable<Paginated<PublicReview>> {
    return this.http
      .get<ApiResponse<Paginated<PublicReview>>>(`${this.api}/hotels/${hotelId}/reviews`, { params: toParams({ page, per_page: perPage }) })
      .pipe(map((r) => r.data));
  }

  summary(hotelId: number): Observable<RatingSummary> {
    return this.http.get<ApiResponse<RatingSummary>>(`${this.api}/hotels/${hotelId}/rating-summary`).pipe(map((r) => r.data));
  }

  // --- hotel staff
  hotelList(query: HotelReviewQuery = {}): Observable<Paginated<HotelReview> & { awaiting_reply: number }> {
    return this.http
      .get<ApiResponse<Paginated<HotelReview> & { awaiting_reply: number }>>(`${this.api}/reviews`, { params: toParams({ ...query }) })
      .pipe(map((r) => r.data));
  }

  reply(id: number, reply: string): Observable<HotelReview> {
    return this.http.patch<ApiResponse<HotelReview>>(`${this.api}/reviews/${id}/reply`, { reply }).pipe(map((r) => r.data));
  }

  // --- super admin
  adminList(query: { hotel_id?: number; status?: 'published' | 'hidden'; page?: number; per_page?: number } = {}): Observable<Paginated<AdminReview>> {
    return this.http
      .get<ApiResponse<Paginated<AdminReview>>>(`${this.api}/admin/reviews`, { params: toParams({ ...query }) })
      .pipe(map((r) => r.data));
  }

  hide(id: number, reason: string): Observable<AdminReview> {
    return this.http.patch<ApiResponse<AdminReview>>(`${this.api}/admin/reviews/${id}/hide`, { reason }).pipe(map((r) => r.data));
  }

  unhide(id: number): Observable<AdminReview> {
    return this.http.patch<ApiResponse<AdminReview>>(`${this.api}/admin/reviews/${id}/unhide`, {}).pipe(map((r) => r.data));
  }
}
