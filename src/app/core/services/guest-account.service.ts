import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { ApiResponse } from '../models/api.models';

/** The guest's copy of their details at one hotel (what that hotel sees). */
export interface GuestHotelProfile {
  hotel_slug: string;
  hotel_name: string;
  name: string;
  email: string;
  phone: string | null;
  /** differs from the account's own details */
  differs: boolean;
}

/** The signed-in guest's HotelDesk account (never shown to hotels). */
export interface GuestAccount {
  email: string;
  name: string;
  phone: string | null;
  email_verified: boolean;
  last_login_at: string | null;
  profiles: GuestHotelProfile[];
}

@Injectable({ providedIn: 'root' })
export class GuestAccountService {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(API_BASE_URL)}/guest/account`;

  get(): Observable<GuestAccount> {
    return this.http.get<ApiResponse<GuestAccount>>(this.url).pipe(map((r) => r.data));
  }

  /** The account's own details only; hotels' copies don't change. */
  update(details: { name: string; phone: string | null }): Observable<GuestAccount> {
    return this.http.patch<ApiResponse<GuestAccount>>(this.url, details).pipe(map((r) => r.data));
  }

  /** "Also update your details at {hotel}": copy the account's details to that hotel's profile. */
  syncProfile(hotelSlug: string): Observable<GuestAccount> {
    return this.http.put<ApiResponse<GuestAccount>>(`${this.url}/profiles/${encodeURIComponent(hotelSlug)}`, {}).pipe(map((r) => r.data));
  }

  changeEmail(email: string, currentPassword: string): Observable<GuestAccount> {
    return this.http.post<ApiResponse<GuestAccount>>(`${this.url}/email`, { email, current_password: currentPassword }).pipe(map((r) => r.data));
  }

  delete(currentPassword: string): Observable<void> {
    return this.http.delete<ApiResponse<null>>(this.url, { body: { current_password: currentPassword } }).pipe(map(() => undefined));
  }
}
