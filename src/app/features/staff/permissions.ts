import { StaffRole } from '../../core/models/api.models';

export interface Permission {
  label: string;
  roles: StaffRole[];
}

/**
 * What each staff role may do, read-only. Mirrors the route filters in
 * hotel-api/app/Config/Routes.php ($admin, $staff, $finance, $canBook,
 * $canViewBooks); the API enforces them, this table only explains them.
 * Keep the two in step when a filter changes.
 */
export const PERMISSIONS: { group: string; items: Permission[] }[] = [
  {
    group: 'Bookings',
    items: [
      { label: 'View bookings', roles: ['hotel_admin', 'front_desk', 'accounting'] },
      { label: 'Create and cancel bookings', roles: ['hotel_admin', 'front_desk'] },
      { label: 'Confirm, check in, check out, no-show', roles: ['hotel_admin', 'front_desk'] },
    ],
  },
  {
    group: 'Guests & rooms',
    items: [
      { label: 'View and edit guests', roles: ['hotel_admin', 'front_desk'] },
      { label: 'View rooms', roles: ['hotel_admin', 'front_desk'] },
      { label: 'Add and edit rooms, room types and rates', roles: ['hotel_admin'] },
    ],
  },
  {
    group: 'Money',
    items: [
      { label: 'View payments and the payment report', roles: ['hotel_admin', 'accounting'] },
      { label: 'Record payments and refunds', roles: ['hotel_admin', 'accounting'] },
    ],
  },
  {
    group: 'Administration',
    items: [{ label: 'Manage staff accounts', roles: ['hotel_admin'] }],
  },
];
