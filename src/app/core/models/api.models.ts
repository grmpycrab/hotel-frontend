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
  /** Staff login ID such as SEA-FD-001; null for guests (they sign in with email). */
  username: string | null;
  name: string;
  email: string | null;
  role: Role;
  /** null only for super_admin */
  hotel_id: number | null;
  /** The hotel's public page slug (hotels.subdomain); null for super_admin. */
  hotel_slug?: string | null;
  /** Set on new or reset accounts: every screen is blocked until the password is changed. */
  must_change_password: boolean;
  /** super_admin with role preview enabled: shows the "View as" picker */
  can_preview?: boolean;
  /** Set while a super_admin previews another role; role/hotel_id above are the previewed ones. */
  previewing?: PreviewTarget | null;
}

export interface PreviewTarget {
  role: Exclude<Role, 'super_admin'>;
  hotel_id: number;
  hotel_name: string;
}

/** GET /api/hotel: the signed-in user's own hotel. */
export interface TenantHotel {
  id: number;
  name: string;
  code: string;
  city?: string | null;
  /** front desk may check out a guest who still owes money */
  allow_frontdesk_checkout_with_balance?: boolean;
  /** no payment method saved for the public page (guests are offered cash); hotel admin is warned */
  payment_methods_missing?: boolean;
  /** the public page's slug while it is live (guests book there), else null */
  public_slug?: string | null;
  /** number of rooms (sizes the room board's loading skeleton) */
  room_count?: number;
  logo_url: string | null;
  theme_color: string | null;
  currency: string;
  time_zone: string;
  /** enabled feature switches, e.g. ['online_payments', 'reviews'] */
  features?: string[];
}

export interface PreviewOptions {
  roles: PreviewTarget['role'][];
  hotels: { id: number; name: string; code: string }[];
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
  /** detail response only (GET bookings/{id}); list rows leave it out */
  notes?: string | null;
  created_at: string;
  updated_at: string;
  /** present on list responses */
  guest_name?: string;
  guest_email?: string;
  rooms: BookingRoom[];
  /** total minus payments net of refunds (negative: refund due) */
  balance_due?: string;
  /** detail only: set when checked out while money was owed */
  checkout_exception?: CheckoutException | null;
}

export type BalanceReason = 'company_pays' | 'guest_transfer' | 'disputed' | 'manager_approved' | 'other';

export const BALANCE_REASON_LABEL: Record<BalanceReason, string> = {
  company_pays: 'Company will pay',
  guest_transfer: 'Guest will transfer',
  disputed: 'Disputed charge',
  manager_approved: 'Manager approved',
  other: 'Other',
};

export interface CheckoutException {
  reason: BalanceReason;
  note: string | null;
  expected_payment_date: string | null;
  amount_outstanding: string;
  created_at: string;
  user_name: string | null;
}

/** GET bookings/outstanding: checked-out bookings that owe money or are owed a refund. */
export interface OutstandingRow {
  id: number;
  reference: string;
  check_out: string;
  guest_name: string;
  total_price: string;
  /** negative: refund due */
  balance: string;
  /** null: checked out before reasons were recorded */
  reason: BalanceReason | null;
  note: string | null;
  expected_payment_date: string | null;
  days_overdue: number;
}

export interface OutstandingPage extends Paginated<OutstandingRow> {
  totals: { bookings: number; owed: string; refunds_due: string };
}

/** GET/PATCH hotel/settings (hotel admin) */
export interface HotelSettings {
  allow_frontdesk_checkout_with_balance: boolean;
  /** 'HH:MM': arrivals not checked in by then (hotel's time) notify staff */
  overdue_arrival_time: string;
}

/**
 * The few booking fields the room board, the timeline and the room drawer
 * draw. A full Booking is one too; slim endpoints (dashboard, calendar)
 * return only these.
 */
export interface Stay {
  id: number;
  check_in: string;
  check_out: string;
  status: BookingStatus;
  guest_name?: string;
  rooms: Pick<BookingRoom, 'room_id' | 'room_number'>[];
  /** dashboard and calendar: what is still owed (negative: refund due) */
  balance_due?: string;
}

/** GET /dashboard: counts and totals computed in SQL. Parts depend on the role. */
export interface DashboardData {
  today: string;
  counts?: {
    arrivals_pending: number;
    arrivals_done: number;
    departures_pending: number;
    departures_done: number;
    overdue: number;
    pending_total: number;
    sellable_rooms: number;
  };
  /** booked rooms per night, oldest first, ending tonight */
  occupancy?: { night: string; booked: number }[];
  rooms?: Room[];
  /** stays touching today .. 7 days ahead */
  stays?: Stay[];
  revenue?: { days: { day: string; net: string }[]; payments_today: number };
  /** finance roles: this week (Monday on) and balances still owed */
  money?: {
    week: { from: string; received: string; refunded: string; net: string; payments: number };
    outstanding: { bookings: number; amount: string };
    /** checked out while money is still owed */
    unpaid_checkouts: { bookings: number; amount: string };
  };
  activity: DashboardActivity[];
}

export type DashboardActivity =
  | { kind: 'new' | 'status'; at: string; booking_id: number; status: BookingStatus; guest_name: string; room_numbers: string }
  | { kind: 'payment' | 'refund'; at: string; booking_id: number; payment_id: number; amount: string };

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

/** A card in the public directory (GET /api/directory/hotels). */
export interface DirectoryHotel extends HotelListing {
  rating_avg: number | null;
  rating_count: number;
  /** Lowest base rate of a room type that has a bookable room; null when none. */
  from_rate: number | null;
  cover: { url: string; thumb_url: string | null; caption: string | null } | null;
  /** Only when the search sent a location and the hotel has coordinates. */
  distance_km: number | null;
  /** Up to 3 names, standard amenities first. */
  amenities: string[];
}

export type DirectorySort = 'nearest' | 'rating' | 'price';

export interface DirectorySearch {
  q?: string;
  sort?: DirectorySort;
  amenities?: string[];
  /** The visitor's position, rounded to about 1 km; sent with this request only. */
  near?: { lat: number; lng: number } | null;
  page?: number;
}

export interface DirectoryResult {
  items: DirectoryHotel[];
  pagination: { page: number; per_page: number; total: number };
  /** Filter options: standard hotel amenities that listed hotels have. */
  amenities: { code: string; name: string }[];
}

export interface RoomType {
  id: number;
  hotel_id: number;
  name: string;
  description: string | null;
  base_rate: string;
  capacity: number;
  /** names of the linked amenities (set on the Public page screen) */
  amenities: string[];
  /** cached from published reviews; null until the first one */
  rating_avg?: string | null;
  rating_count?: number;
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
  /** the profile can sign in (the account itself is never returned) */
  has_account?: boolean;
  name: string;
  email: string | null;
  phone: string | null;
  id_number: string | null;
  created_at: string;
  /** present on GET /guests/{id} */
  bookings?: Booking[];
}

export type PaymentMethod = 'cash' | 'card' | 'gcash' | 'bank_transfer' | 'other';
export type PaymentType = 'deposit' | 'balance' | 'full' | 'refund';

export interface Payment {
  id: number;
  booking_id: number;
  amount: string;
  method: PaymentMethod;
  type: PaymentType;
  reference_no: string | null;
  paid_at: string;
  /** staff member who recorded it (null for older payments) */
  recorded_by_name?: string | null;
}

export interface PaymentSummary {
  items: Payment[];
  total_price: string;
  net_paid: string;
  balance_due: string;
}

/** GET payments/summary: totals for a date range and net per day (only days with payments). */
export interface PaymentTotals {
  totals: { received: string; refunded: string; net: string; count: number };
  days: { day: string; net: string; count: number }[];
}

export type StaffRole = 'hotel_admin' | 'front_desk' | 'accounting';

export interface StaffMember {
  id: number;
  hotel_id: number;
  role: StaffRole;
  /** Generated login ID ({hotel code}-{HA|FD|AS}-NNN); never changes, even if the role does. */
  username: string;
  name: string;
  email: string | null;
  phone: string | null;
  status: 'active' | 'inactive';
  /** true until the person replaces the temporary password */
  must_change_password: boolean;
  /** set when they used "Forgot password"; cleared by a reset */
  password_reset_requested_at: string | null;
}

export type HotelStatus = 'active' | 'suspended' | 'trial';

export interface Hotel extends HotelListing {
  id: number;
  /** Prefix of every staff login ID (SEA → SEA-FD-001). Fixed once the hotel exists. */
  code: string;
  /** staff "forgot password" requests waiting for an admin (list endpoint only) */
  pending_resets?: number;
  /** feature flags switched on (list endpoint only) */
  active_features?: number;
  /** the public page is published (list endpoint only) */
  is_public?: boolean;
  address: string | null;
  status: HotelStatus;
}

export interface FeatureFlag {
  feature_key: string;
  is_enabled: boolean;
  updated_at: string;
}

/* ---------- Reviews ---------- */

/** Optional category scores; null = the guest skipped it. */
export type ReviewCategory = 'cleanliness' | 'room_comfort' | 'staff_service' | 'value_for_money';

export interface ReviewScores {
  overall: number;
  cleanliness: number | null;
  room_comfort: number | null;
  staff_service: number | null;
  value_for_money: number | null;
}

/** A published review as the public sees it (guest shown as "Ana C."). */
export interface PublicReview extends ReviewScores {
  id: number;
  guest_name: string;
  comment: string | null;
  created_at: string;
  hotel_reply: string | null;
  replied_at: string | null;
}

/** A review as the hotel's staff see it. */
export interface HotelReview extends ReviewScores {
  id: number;
  booking_id: number;
  guest_name: string;
  comment: string | null;
  status: 'published' | 'hidden';
  hidden_at: string | null;
  hidden_reason: string | null;
  hotel_reply: string | null;
  replied_at: string | null;
  created_at: string;
  check_in: string;
  check_out: string;
  room_types: string[];
}

/** A review in the super admin's moderation list. */
export interface AdminReview {
  id: number;
  hotel_id: number;
  hotel_name: string;
  booking_id: number;
  overall: number;
  comment: string | null;
  status: 'published' | 'hidden';
  hidden_by: number | null;
  hidden_at: string | null;
  hidden_reason: string | null;
  hotel_reply: string | null;
  created_at: string;
  guest_name: string;
}

/** A guest's own review. */
export interface GuestReview extends ReviewScores {
  id: number;
  booking_id: number;
  comment: string | null;
  status: 'published' | 'hidden';
  hotel_reply: string | null;
  replied_at: string | null;
  created_at: string;
  check_in: string;
  check_out: string;
}

/** A checked-out stay the guest can still review. */
export interface PendingReview {
  /** the booking id */
  id: number;
  check_in: string;
  check_out: string;
  total_price: string;
  rooms: { room_number: string; room_type_name: string }[];
}

export interface RatingSummary {
  rating_avg: string | null;
  rating_count: number;
  categories: Record<ReviewCategory, string | null>;
  /** published reviews per overall score: { "5": 12, "4": 3, ... } */
  distribution: Record<string, number>;
}
