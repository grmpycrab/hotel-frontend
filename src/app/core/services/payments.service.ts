import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { ApiResponse, Paginated, Payment, PaymentTotals } from '../models/api.models';
import { toParams } from './http-params';

/** Hotel-wide payment report (accounting / admin). Per-booking payments live in BookingsService. */
@Injectable({ providedIn: 'root' })
export class PaymentsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(API_BASE_URL)}/payments`;

  /** one page of the payments in [from, to], oldest first */
  list(from: string, to: string, page = 1, perPage = 50): Observable<Paginated<Payment>> {
    return this.http
      .get<ApiResponse<Paginated<Payment>>>(this.url, { params: toParams({ from, to, page, per_page: perPage }) })
      .pipe(map((res) => res.data));
  }

  /** totals and net per day for [from, to], summed by the API */
  summary(from: string, to: string): Observable<PaymentTotals> {
    return this.http
      .get<ApiResponse<PaymentTotals>>(`${this.url}/summary`, { params: toParams({ from, to }) })
      .pipe(map((res) => res.data));
  }

  /** every payment in [from, to] as a CSV file, written by the API as it reads the rows */
  exportCsv(from: string, to: string): Observable<Blob> {
    return this.http.get(`${this.url}/export`, { params: toParams({ from, to }), responseType: 'blob' });
  }
}
