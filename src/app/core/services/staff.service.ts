import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { ApiResponse, StaffMember, StaffRole } from '../models/api.models';

export interface NewStaff {
  name: string;
  email: string;
  password: string;
  role: StaffRole;
  phone?: string;
}

export interface StaffChanges {
  name?: string;
  phone?: string;
  role?: StaffRole;
  status?: 'active' | 'inactive';
  password?: string;
}

/** Staff accounts of the signed-in hotel_admin's own hotel. */
@Injectable({ providedIn: 'root' })
export class StaffService {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(API_BASE_URL)}/staff`;

  list(): Observable<StaffMember[]> {
    return this.http.get<ApiResponse<StaffMember[]>>(this.url).pipe(map((res) => res.data));
  }

  create(staff: NewStaff): Observable<StaffMember> {
    return this.http.post<ApiResponse<StaffMember>>(this.url, staff).pipe(map((res) => res.data));
  }

  update(id: number, changes: StaffChanges): Observable<StaffMember> {
    return this.http.patch<ApiResponse<StaffMember>>(`${this.url}/${id}`, changes).pipe(map((res) => res.data));
  }
}
