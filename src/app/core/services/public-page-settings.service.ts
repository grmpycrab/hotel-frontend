import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { ApiResponse } from '../models/api.models';

export interface SettingsPhoto {
  id: number;
  url: string;
  thumb_url: string;
  caption: string | null;
  is_cover?: boolean;
}

export interface SettingsAmenity {
  id: number;
  code: string;
  name: string;
  icon: string;
  scope: 'hotel' | 'room';
  /** this hotel's own amenity (can be renamed / deleted) */
  custom: boolean;
}

export interface PublicProfile {
  slug: string;
  name: string;
  logo_url: string | null;
  theme_color: string | null;
  description: string | null;
  address: string | null;
  city: string | null;
  province: string | null;
  country: string | null;
  latitude: string | null;
  longitude: string | null;
  check_in_time: string;
  check_out_time: string;
  /** '12h' (2:00 PM) or '24h' (14:00) */
  time_format: '12h' | '24h';
  cancellation_policy: string | null;
  payment_methods: string[];
  contact_phone: string | null;
  contact_email: string | null;
  facebook_url: string | null;
  is_public: boolean;
  currency: string;
}

export interface SettingsRoomType {
  id: number;
  name: string;
  description: string | null;
  bed_type: string | null;
  size_sqm: string | null;
  amenity_ids: number[];
  photos: SettingsPhoto[];
}

/** GET /api/hotel/public-page: everything the public page reads, for its settings screen. */
export interface PublicPageSettings {
  hotel: PublicProfile;
  /** the platform has the 'public_page' feature on for this hotel */
  feature_enabled: boolean;
  photos: SettingsPhoto[];
  amenities: SettingsAmenity[];
  /** hotel-wide amenities picked for this hotel */
  amenity_ids: number[];
  room_types: SettingsRoomType[];
  payment_method_options: string[];
  limits: { photo_max_bytes: number; max_hotel_photos: number; max_room_type_photos: number };
}

export type ProfileInput = Partial<Omit<PublicProfile, 'slug' | 'name' | 'logo_url' | 'currency'>> & { amenity_ids?: number[] };

export interface RoomTypeDetailsInput {
  description?: string | null;
  bed_type?: string | null;
  size_sqm?: string | null;
  amenity_ids?: number[];
}

/**
 * Public page settings (hotel_admin). Every change answers with the whole
 * settings object, so the screen just replaces its state.
 */
@Injectable({ providedIn: 'root' })
export class PublicPageSettingsService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_BASE_URL);

  load(): Observable<PublicPageSettings> {
    return this.unwrap(this.http.get<ApiResponse<PublicPageSettings>>(`${this.api}/hotel/public-page`));
  }

  /** The PATCH answers with the settings too. */
  updateProfile(changes: ProfileInput): Observable<PublicPageSettings> {
    return this.unwrap(this.http.patch<ApiResponse<PublicPageSettings>>(`${this.api}/hotel/public-page`, changes));
  }

  uploadLogo(file: File): Observable<PublicPageSettings> {
    return this.unwrap(this.http.post<ApiResponse<PublicPageSettings>>(`${this.api}/hotel/public-page/logo`, this.form(file)));
  }

  deleteLogo(): Observable<PublicPageSettings> {
    return this.unwrap(this.http.delete<ApiResponse<PublicPageSettings>>(`${this.api}/hotel/public-page/logo`));
  }

  uploadHotelPhoto(file: File, caption = ''): Observable<PublicPageSettings> {
    return this.unwrap(this.http.post<ApiResponse<PublicPageSettings>>(`${this.api}/hotel/photos`, this.form(file, caption)));
  }

  captionHotelPhoto(id: number, caption: string): Observable<PublicPageSettings> {
    return this.unwrap(this.http.patch<ApiResponse<PublicPageSettings>>(`${this.api}/hotel/photos/${id}`, { caption }));
  }

  setCover(id: number): Observable<PublicPageSettings> {
    return this.unwrap(this.http.post<ApiResponse<PublicPageSettings>>(`${this.api}/hotel/photos/${id}/cover`, {}));
  }

  orderHotelPhotos(ids: number[]): Observable<PublicPageSettings> {
    return this.unwrap(this.http.put<ApiResponse<PublicPageSettings>>(`${this.api}/hotel/photos/order`, { ids }));
  }

  deleteHotelPhoto(id: number): Observable<PublicPageSettings> {
    return this.unwrap(this.http.delete<ApiResponse<PublicPageSettings>>(`${this.api}/hotel/photos/${id}`));
  }

  uploadRoomTypePhoto(typeId: number, file: File, caption = ''): Observable<PublicPageSettings> {
    return this.unwrap(this.http.post<ApiResponse<PublicPageSettings>>(`${this.api}/room-types/${typeId}/photos`, this.form(file, caption)));
  }

  captionRoomTypePhoto(id: number, caption: string): Observable<PublicPageSettings> {
    return this.unwrap(this.http.patch<ApiResponse<PublicPageSettings>>(`${this.api}/room-type-photos/${id}`, { caption }));
  }

  orderRoomTypePhotos(typeId: number, ids: number[]): Observable<PublicPageSettings> {
    return this.unwrap(this.http.put<ApiResponse<PublicPageSettings>>(`${this.api}/room-types/${typeId}/photos/order`, { ids }));
  }

  deleteRoomTypePhoto(id: number): Observable<PublicPageSettings> {
    return this.unwrap(this.http.delete<ApiResponse<PublicPageSettings>>(`${this.api}/room-type-photos/${id}`));
  }

  updateRoomType(typeId: number, details: RoomTypeDetailsInput): Observable<PublicPageSettings> {
    return this.unwrap(this.http.patch<ApiResponse<PublicPageSettings>>(`${this.api}/room-types/${typeId}/public-details`, details));
  }

  createAmenity(name: string, scope: 'hotel' | 'room'): Observable<PublicPageSettings> {
    return this.unwrap(this.http.post<ApiResponse<PublicPageSettings>>(`${this.api}/amenities`, { name, scope }));
  }

  renameAmenity(id: number, name: string): Observable<PublicPageSettings> {
    return this.unwrap(this.http.patch<ApiResponse<PublicPageSettings>>(`${this.api}/amenities/${id}`, { name }));
  }

  deleteAmenity(id: number): Observable<PublicPageSettings> {
    return this.unwrap(this.http.delete<ApiResponse<PublicPageSettings>>(`${this.api}/amenities/${id}`));
  }

  private form(file: File, caption = ''): FormData {
    const body = new FormData();
    body.append('file', file);
    if (caption.trim()) body.append('caption', caption.trim());
    return body;
  }

  private unwrap(request: Observable<ApiResponse<PublicPageSettings>>): Observable<PublicPageSettings> {
    return request.pipe(map((r) => r.data));
  }
}
