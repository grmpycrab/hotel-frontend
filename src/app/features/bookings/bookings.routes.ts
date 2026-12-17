import { Routes } from '@angular/router';

import { authGuard } from '../../core/guards/auth.guard';
import { guestToPublicPageGuard } from '../../core/guards/guest-redirect.guard';
import { confirmDiscardChanges } from '../../shared/ui/unsaved-changes';

export const BOOKINGS_ROUTES: Routes = [
  {
    path: '',
    title: 'Bookings',
    loadComponent: () => import('./booking-list/booking-list').then((m) => m.BookingList),
  },
  {
    path: 'new',
    title: 'New booking',
    // guests (still allowed by roles, so old links work) go to the public page
    canActivate: [authGuard, guestToPublicPageGuard],
    data: { roles: ['guest', 'front_desk', 'hotel_admin'] },
    canDeactivate: [confirmDiscardChanges],
    loadComponent: () => import('./booking-new/booking-new').then((m) => m.BookingNew),
  },
  {
    path: ':id',
    title: 'Booking',
    canDeactivate: [confirmDiscardChanges],
    loadComponent: () => import('./booking-detail/booking-detail').then((m) => m.BookingDetail),
  },
];
