import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { ApiResponse, DashboardData } from '../models/api.models';

/** Home screen data in one request; counts and totals come from SQL. */
@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(API_BASE_URL)}/dashboard`;

  get(): Observable<DashboardData> {
    return this.http.get<ApiResponse<DashboardData>>(this.url).pipe(map((res) => res.data));
  }
}
