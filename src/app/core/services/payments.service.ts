import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { ApiResponse, PaymentReport } from '../models/api.models';
import { toParams } from './http-params';

/** Hotel-wide payment report (accounting / admin). Per-booking payments live in BookingsService. */
@Injectable({ providedIn: 'root' })
export class PaymentsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(API_BASE_URL)}/payments`;

  report(from: string, to: string): Observable<PaymentReport> {
    return this.http
      .get<ApiResponse<PaymentReport>>(this.url, { params: toParams({ from, to }) })
      .pipe(map((res) => res.data));
  }
}
