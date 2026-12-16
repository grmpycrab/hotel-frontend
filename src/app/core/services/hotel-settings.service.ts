import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import { ApiResponse, HotelSettings } from '../models/api.models';

/** The hotel admin's operational settings for their own hotel. */
@Injectable({ providedIn: 'root' })
export class HotelSettingsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(API_BASE_URL)}/hotel/settings`;

  get(): Observable<HotelSettings> {
    return this.http.get<ApiResponse<HotelSettings>>(this.url).pipe(map((r) => r.data));
  }

  update(changes: Partial<HotelSettings>): Observable<HotelSettings> {
    return this.http.patch<ApiResponse<HotelSettings>>(this.url, changes).pipe(map((r) => r.data));
  }
}
