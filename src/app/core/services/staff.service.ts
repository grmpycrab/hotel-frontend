import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { ApiResponse, StaffMember, StaffRole } from '../models/api.models';

export interface NewStaff {
  name: string;
  /** optional for staff; they sign in with the generated login ID */
  email?: string;
  /** temporary: the person must change it on first sign-in */
  password: string;
  role: StaffRole;
  phone?: string;
}

export interface StaffChanges {
  name?: string;
  email?: string;
  phone?: string;
  role?: StaffRole;
  status?: 'active' | 'inactive';
  /** resets to a temporary password; the person must change it on next sign-in */
  password?: string;
}

/**
 * Staff accounts. Without hotelId: the signed-in hotel_admin's own hotel
 * (/api/staff). With hotelId: any hotel, for super_admin
 * (/api/admin/hotels/{id}/staff).
 */
@Injectable({ providedIn: 'root' })
export class StaffService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_BASE_URL);

  list(hotelId?: number): Observable<StaffMember[]> {
    return this.http.get<ApiResponse<StaffMember[]>>(this.url(hotelId)).pipe(map((res) => res.data));
  }

  create(staff: NewStaff, hotelId?: number): Observable<StaffMember> {
    return this.http.post<ApiResponse<StaffMember>>(this.url(hotelId), staff).pipe(map((res) => res.data));
  }

  update(id: number, changes: StaffChanges, hotelId?: number): Observable<StaffMember> {
    return this.http
      .patch<ApiResponse<StaffMember>>(`${this.url(hotelId)}/${id}`, changes)
      .pipe(map((res) => res.data));
  }

  private url(hotelId?: number): string {
    return hotelId ? `${this.apiUrl}/admin/hotels/${hotelId}/staff` : `${this.apiUrl}/staff`;
  }
}
