import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { ApiResponse, RatePlan, Room, RoomStatus, RoomType } from '../models/api.models';
import { toParams } from './http-params';

export interface RoomInput {
  room_type_id: number;
  room_number: string;
  floor?: string | null;
  status?: RoomStatus;
}

export interface RoomTypeInput {
  name: string;
  description?: string | null;
  base_rate: string;
  capacity: number;
  amenities?: string[] | null;
}

export interface RatePlanInput {
  name: string;
  start_date: string;
  end_date: string;
  price: string;
  is_promo: boolean;
}

/** Rooms, room types and rate plans of the signed-in user's hotel. */
@Injectable({ providedIn: 'root' })
export class RoomsService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_BASE_URL);

  rooms(query: { status?: RoomStatus; room_type_id?: number } = {}): Observable<Room[]> {
    return this.get<Room[]>('/rooms', toParams(query));
  }

  available(check_in: string, check_out: string, room_type_id?: number): Observable<Room[]> {
    return this.get<Room[]>('/rooms/available', toParams({ check_in, check_out, room_type_id }));
  }

  createRoom(room: RoomInput): Observable<Room> {
    return this.send<Room>('POST', '/rooms', room);
  }

  updateRoom(id: number, changes: Partial<RoomInput>): Observable<Room> {
    return this.send<Room>('PATCH', `/rooms/${id}`, changes);
  }

  roomTypes(): Observable<RoomType[]> {
    return this.get<RoomType[]>('/room-types');
  }

  createRoomType(type: RoomTypeInput): Observable<RoomType> {
    return this.send<RoomType>('POST', '/room-types', type);
  }

  updateRoomType(id: number, changes: Partial<RoomTypeInput>): Observable<RoomType> {
    return this.send<RoomType>('PATCH', `/room-types/${id}`, changes);
  }

  ratePlans(roomTypeId: number): Observable<RatePlan[]> {
    return this.get<RatePlan[]>(`/room-types/${roomTypeId}/rate-plans`);
  }

  createRatePlan(roomTypeId: number, plan: RatePlanInput): Observable<RatePlan> {
    return this.send<RatePlan>('POST', `/room-types/${roomTypeId}/rate-plans`, plan);
  }

  deleteRatePlan(id: number): Observable<null> {
    return this.send<null>('DELETE', `/rate-plans/${id}`);
  }

  private get<T>(path: string, params = toParams({})): Observable<T> {
    return this.http.get<ApiResponse<T>>(this.api + path, { params }).pipe(map((res) => res.data));
  }

  private send<T>(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: object): Observable<T> {
    return this.http.request<ApiResponse<T>>(method, this.api + path, { body }).pipe(map((res) => res.data));
  }
}
