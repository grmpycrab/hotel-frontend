import { Routes } from '@angular/router';

import { authGuard, guestOnlyGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'bookings' },
  {
    path: 'login',
    canActivate: [guestOnlyGuard],
    loadComponent: () => import('./features/auth/login/login').then((m) => m.Login),
  },
  {
    path: 'bookings',
    canActivate: [authGuard],
    data: { roles: ['guest', 'front_desk', 'hotel_admin', 'accounting'] },
    loadChildren: () => import('./features/bookings/bookings.routes').then((m) => m.BOOKINGS_ROUTES),
  },
  // TODO(README item 5): add the 404/403/500 error pages here once they exist.
];
