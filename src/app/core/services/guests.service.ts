import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { ApiResponse, Guest, Paginated } from '../models/api.models';
import { toParams } from './http-params';

export interface GuestInput {
  name: string;
  email: string;
  phone?: string | null;
  id_number?: string | null;
}

/** Guest records of the signed-in user's hotel (front desk / admin). */
@Injectable({ providedIn: 'root' })
export class GuestsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(API_BASE_URL)}/guests`;

  list(query: { q?: string; page?: number; per_page?: number } = {}): Observable<Paginated<Guest>> {
    return this.http
      .get<ApiResponse<Paginated<Guest>>>(this.url, { params: toParams(query) })
      .pipe(map((res) => res.data));
  }

  get(id: number): Observable<Guest> {
    return this.http.get<ApiResponse<Guest>>(`${this.url}/${id}`).pipe(map((res) => res.data));
  }

  create(guest: GuestInput): Observable<Guest> {
    return this.http.post<ApiResponse<Guest>>(this.url, guest).pipe(map((res) => res.data));
  }

  update(id: number, changes: Partial<GuestInput>): Observable<Guest> {
    return this.http.patch<ApiResponse<Guest>>(`${this.url}/${id}`, changes).pipe(map((res) => res.data));
  }
}
