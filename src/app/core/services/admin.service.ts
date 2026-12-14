import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { ApiResponse, FeatureFlag, Hotel, HotelStatus } from '../models/api.models';

export interface HotelInput {
  name: string;
  subdomain: string;
  city?: string;
  country?: string;
  currency?: string;
  address?: string;
  theme_color?: string;
  logo_url?: string;
  status?: HotelStatus;
}

export interface NewHotel extends HotelInput {
  /** 2–6 letters/digits; set once, cannot be changed later */
  code: string;
  /** first hotel_admin (login ID {code}-HA-001), who then manages the hotel's own staff */
  admin?: { name: string; email?: string; password: string };
}

/** Create response: the hotel plus the generated login ID of its first admin. */
export type CreatedHotel = Hotel & { admin_username?: string };

/** super_admin platform management: tenants and their feature switches. */
@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(API_BASE_URL)}/admin/hotels`;

  hotels(): Observable<Hotel[]> {
    return this.http.get<ApiResponse<Hotel[]>>(this.url).pipe(map((res) => res.data));
  }

  createHotel(hotel: NewHotel): Observable<CreatedHotel> {
    return this.http.post<ApiResponse<CreatedHotel>>(this.url, hotel).pipe(map((res) => res.data));
  }

  updateHotel(id: number, changes: Partial<HotelInput>): Observable<Hotel> {
    return this.http.patch<ApiResponse<Hotel>>(`${this.url}/${id}`, changes).pipe(map((res) => res.data));
  }

  features(hotelId: number): Observable<FeatureFlag[]> {
    return this.http.get<ApiResponse<FeatureFlag[]>>(`${this.url}/${hotelId}/features`).pipe(map((res) => res.data));
  }

  setFeature(hotelId: number, key: string, enabled: boolean): Observable<FeatureFlag[]> {
    return this.http
      .put<ApiResponse<FeatureFlag[]>>(`${this.url}/${hotelId}/features/${encodeURIComponent(key)}`, { is_enabled: enabled })
      .pipe(map((res) => res.data));
  }
}
