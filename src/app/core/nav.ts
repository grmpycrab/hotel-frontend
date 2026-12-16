import { Role } from './models/api.models';
import { IconName } from '../shared/components/icon/icon.component';

export interface NavLink {
  path: string;
  label: string;
  icon: IconName;
  roles: Role[];
  /** count shown next to the link (see App.pendingCount) */
  badge?: 'pending';
  /** shown only when the hotel has this feature switched on (hotel_features) */
  feature?: string;
}

/**
 * Main navigation; each link is shown only to the roles its route allows.
 * Also the "Pages" group of the command palette.
 */
export const NAV: NavLink[] = [
  { path: '/dashboard', label: 'Dashboard', icon: 'dashboard', roles: ['guest', 'front_desk', 'hotel_admin', 'accounting'] },
  { path: '/bookings', label: 'Bookings', icon: 'calendar', roles: ['guest', 'front_desk', 'hotel_admin', 'accounting'], badge: 'pending' },
  { path: '/rooms', label: 'Rooms', icon: 'bed', roles: ['hotel_admin', 'front_desk'] },
  { path: '/room-types', label: 'Room types & rates', icon: 'tag', roles: ['hotel_admin'] },
  { path: '/public-page', label: 'Public page', icon: 'globe', roles: ['hotel_admin'] },
  { path: '/guests', label: 'Guests', icon: 'users', roles: ['hotel_admin', 'front_desk'] },
  { path: '/payments', label: 'Payments', icon: 'wallet', roles: ['hotel_admin', 'accounting'] },
  { path: '/outstanding', label: 'Outstanding balances', icon: 'cash', roles: ['hotel_admin', 'accounting'] },
  { path: '/reviews', label: 'Reviews', icon: 'star', roles: ['hotel_admin', 'front_desk'], feature: 'reviews' },
  { path: '/my-reviews', label: 'Reviews', icon: 'star', roles: ['guest'], feature: 'reviews' },
  { path: '/account', label: 'Your account', icon: 'key', roles: ['guest'] },
  { path: '/staff', label: 'Staff', icon: 'badge', roles: ['hotel_admin'] },
  { path: '/settings', label: 'Hotel settings', icon: 'building', roles: ['hotel_admin'] },
  { path: '/admin/hotels', label: 'Hotels', icon: 'building', roles: ['super_admin'] },
  { path: '/admin/reviews', label: 'Reviews', icon: 'star', roles: ['super_admin'] },
];

/** Links for a role; links tied to a feature need it in `features` (the hotel's enabled switches). */
export function navFor(role: Role | undefined, features: readonly string[] = []): NavLink[] {
  return role ? NAV.filter((link) => link.roles.includes(role) && (!link.feature || features.includes(link.feature))) : [];
}
