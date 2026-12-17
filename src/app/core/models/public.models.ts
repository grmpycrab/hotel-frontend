/** Shapes of the public hotel page API (/api/public/hotels/{slug}). */

export type TimeFormat = '12h' | '24h';

export interface PublicPhoto {
  url: string;
  thumb_url: string;
  caption: string | null;
  is_cover?: boolean;
}

export interface PublicAmenity {
  code: string;
  name: string;
  /** IconName where the icon set has it; unknown names fall back to 'check' */
  icon: string;
}

export interface PublicHotel {
  slug: string;
  name: string;
  logo_url: string | null;
  accent_color: string | null;
  description: string | null;
  location: {
    address: string | null;
    city: string | null;
    province: string | null;
    country: string | null;
    latitude: number | null;
    longitude: number | null;
  };
  currency: string;
  time_zone: string;
  check_in_time: string;
  /** how the hotel shows times: '12h' (2:00 PM, default) or '24h' (14:00) */
  time_format?: TimeFormat;
  check_out_time: string;
  cancellation_policy: string | null;
  payment_methods: string[];
  contact: { phone: string | null; email: string | null; facebook_url: string | null };
  photos: PublicPhoto[];
  amenities: PublicAmenity[];
  rating: {
    rating_avg: string | null;
    rating_count: number;
    categories: Record<string, string | null>;
  };
  reviews_enabled: boolean;
}

export interface PublicRoomType {
  id: number;
  name: string;
  description: string | null;
  base_rate: string;
  capacity: number;
  bed_type: string | null;
  size_sqm: string | null;
  rating_avg: string | null;
  rating_count: number;
  photos: PublicPhoto[];
  amenities: PublicAmenity[];
}

export interface RoomTypeQuote {
  room_type_id: number;
  name: string;
  capacity: number;
  available_count: number;
  nights: number;
  nightly_rate: string;
  nightly_breakdown: Record<string, string>;
  stay_total: string;
}

export interface Availability {
  checkin: string;
  checkout: string;
  guests: number;
  nights: number;
  currency: string;
  room_types: RoomTypeQuote[];
}

export interface StaySearch {
  checkin: string;
  checkout: string;
  adults: number;
  children: number;
}

export interface CartLine {
  room_type_id: number;
  name: string;
  quantity: number;
  capacity: number;
  /** per room, for the whole stay (from the availability quote) */
  stay_total: string;
  nightly_rate: string;
  thumb_url: string | null;
}

export interface PublicBookingInput {
  check_in: string;
  check_out: string;
  adults: number;
  children: number;
  rooms: { room_type_id: number; quantity: number }[];
  special_requests?: string | null;
  payment_method: string;
  expected_total: string;
}

export interface PublicBooking {
  id: number;
  reference: string;
  status: string;
  check_in: string;
  check_out: string;
  nights: number;
  adults: number;
  children: number;
  rooms: { room_type_id: number; name: string; quantity: number; subtotal: string }[];
  total_price: string;
  currency: string;
  payment_method: string;
  special_requests: string | null;
  hotel: { name: string; check_in_time: string; check_out_time: string; time_format?: TimeFormat; cancellation_policy: string | null };
}
