/**
 * Shapes of hotel-api responses.
 *
 * Success: { message, data }   Failure: { message, errors }
 * IDs and counts are numbers; money is a decimal string ("17100.00") so it
 * stays exact. Dates are 'YYYY-MM-DD' strings.
 */

export interface ApiResponse<T> {
  message: string;
  data: T;
}

export interface ApiErrorBody {
  message: string;
  errors: Record<string, string>;
}

export type Role = 'super_admin' | 'hotel_admin' | 'front_desk' | 'accounting' | 'guest';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: Role;
  /** null only for super_admin */
  hotel_id: number | null;
}

export interface LoginResult {
  token: string;
  /** Unix timestamp (seconds) */
  expires_at: number;
  user: AuthUser;
}

export type RoomStatus = 'available' | 'maintenance' | 'out_of_service';

export interface Room {
  id: number;
  room_type_id: number;
  room_number: string;
  floor: string | null;
  status: RoomStatus;
  room_type_name: string;
  base_rate: string;
  capacity: number;
}

export type BookingStatus =
  | 'pending'
  | 'confirmed'
  | 'checked_in'
  | 'checked_out'
  | 'cancelled'
  | 'no_show';

export interface BookingRoom {
  room_id: number;
  room_number: string;
  room_type_id: number;
  room_type_name: string;
  price: string;
}

export interface Booking {
  id: number;
  hotel_id: number;
  guest_id: number;
  booked_by: number | null;
  check_in: string;
  check_out: string;
  adults: number;
  children: number;
  status: BookingStatus;
  total_price: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
  /** present on list responses */
  guest_name?: string;
  guest_email?: string;
  rooms: BookingRoom[];
}

export interface Pagination {
  page: number;
  per_page: number;
  total: number;
}

export interface Paginated<T> {
  items: T[];
  pagination: Pagination;
}

/** Public marketplace listing: the only hotel fields platform.com sees. */
export interface HotelListing {
  name: string;
  subdomain: string;
  logo_url: string | null;
  theme_color: string | null;
  city: string | null;
  country: string | null;
  currency: string;
}

export interface RoomType {
  id: number;
  hotel_id: number;
  name: string;
  description: string | null;
  base_rate: string;
  capacity: number;
  amenities: string[] | null;
}

export interface RatePlan {
  id: number;
  room_type_id: number;
  name: string;
  start_date: string;
  end_date: string;
  price: string;
  is_promo: boolean;
}

export interface Guest {
  id: number;
  hotel_id: number;
  user_id: number | null;
  name: string;
  email: string | null;
  phone: string | null;
  id_number: string | null;
  created_at: string;
  /** present on GET /guests/{id} */
  bookings?: Booking[];
}

export type PaymentMethod = 'cash' | 'card' | 'gcash' | 'bank_transfer' | 'other';
export type PaymentType = 'deposit' | 'full' | 'refund';

export interface Payment {
  id: number;
  booking_id: number;
  amount: string;
  method: PaymentMethod;
  type: PaymentType;
  reference_no: string | null;
  paid_at: string;
}

export interface PaymentSummary {
  items: Payment[];
  total_price: string;
  net_paid: string;
  balance_due: string;
}

export interface PaymentReport {
  items: Payment[];
  totals: { received: string; refunded: string; net: string };
}

export type StaffRole = 'hotel_admin' | 'front_desk' | 'accounting';

export interface StaffMember {
  id: number;
  role: StaffRole;
  name: string;
  email: string;
  phone: string | null;
  status: 'active' | 'inactive';
}

export type HotelStatus = 'active' | 'suspended' | 'trial';

export interface Hotel extends HotelListing {
  id: number;
  address: string | null;
  status: HotelStatus;
}

export interface FeatureFlag {
  feature_key: string;
  is_enabled: boolean;
  updated_at: string;
}
