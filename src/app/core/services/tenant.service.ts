import { HttpClient } from '@angular/common/http';
import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';

import { API_BASE_URL } from '../config/api.config';
import { ApiResponse, TenantHotel } from '../models/api.models';
import { isoDate } from '../utils/dates';
import { loginMemory } from '../utils/login-memory';
import { AuthService } from './auth.service';

const DEFAULT_CURRENCY = 'PHP';

/**
 * The signed-in user's hotel (GET /api/hotel): name, logo, accent colour,
 * currency and time zone. Loaded whenever a hotel user signs in or switches
 * (role preview); empty for super_admin and signed-out visitors.
 */
@Injectable({ providedIn: 'root' })
export class TenantService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_BASE_URL);
  private readonly auth = inject(AuthService);

  readonly hotel = signal<TenantHotel | null>(null);
  /** true while GET /api/hotel is on its way (the sidebar keeps the chip's place) */
  readonly pending = signal(false);
  readonly currency = computed(() => this.hotel()?.currency || DEFAULT_CURRENCY);
  /** IANA zone; undefined means the browser's own */
  readonly timeZone = computed(() => this.hotel()?.time_zone || undefined);
  /** the hotel's enabled feature switches */
  readonly features = computed(() => this.hotel()?.features ?? []);
  /** guest reviews are switched on for this hotel */
  readonly reviewsEnabled = computed(() => this.features().includes('reviews'));

  constructor() {
    effect(() => {
      const user = this.auth.user();
      // With a temporary password the API answers 403 to everything except
      // the password change; load the hotel once the password is changed.
      const hotelId = user && user.role !== 'super_admin' && !user.must_change_password ? user.hotel_id : null;
      if (hotelId === null) {
        this.hotel.set(null);
        return;
      }
      if (untracked(this.hotel)?.id === hotelId) return;
      // the sign-in page shows the last staff hotel's logo; guests and a
      // super admin previewing a hotel don't change it
      const staffSignIn = user?.role !== 'guest' && !user?.previewing;
      this.pending.set(true);
      this.http.get<ApiResponse<TenantHotel>>(`${this.apiUrl}/hotel`).subscribe({
        next: (res) => {
          this.hotel.set(res.data);
          this.pending.set(false);
          if (staffSignIn && res.data) loginMemory.setHotelLogo(res.data.logo_url);
        },
        // Branding is optional: keep the default look if it can't be loaded.
        error: () => {
          this.hotel.set(null);
          this.pending.set(false);
        },
      });
    });
  }

  /** Today's date ('YYYY-MM-DD') at the hotel. */
  today(): string {
    return isoDate(new Date(), this.timeZone());
  }
}
