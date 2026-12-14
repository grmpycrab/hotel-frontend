import { Routes } from '@angular/router';

export const BOOKINGS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./booking-list/booking-list').then((m) => m.BookingList),
  },
];
