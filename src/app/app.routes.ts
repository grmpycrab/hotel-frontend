import { inject } from '@angular/core';
import { Routes, UrlMatcher, UrlSegment } from '@angular/router';

import { authGuard, guestOnlyGuard } from './core/guards/auth.guard';
import { guestToAccountGuard } from './core/guards/guest-redirect.guard';
import { AuthService } from './core/services/auth.service';
import { PublicSiteService } from './core/services/public-site.service';
import { confirmDiscardChanges } from './shared/ui/unsaved-changes';

/** Matches /{page} and /h/{slug}/{page} (slug as a route param). */
const onSiteOrPlatform = (page: string): UrlMatcher => (s) =>
  s.length === 1 && s[0].path === page
    ? { consumed: s }
    : s.length === 3 && s[0].path === 'h' && s[2].path === page
      ? { consumed: s, posParams: { slug: s[1] } }
      : null;

export const routes: Routes = [
  {
    // A hotel's public site at its subdomain (production): /, /checkout,
    // /booking/{ref}. Every other path (/login, /bookings…) is the app.
    path: '',
    canMatch: [(_: unknown, segments: UrlSegment[]) => inject(PublicSiteService).hostSlug !== null
      && inject(PublicSiteService).isPublicPath('/' + segments.map((s) => s.path).join('/'))],
    loadChildren: () => import('./features/public/public.routes').then((m) => m.PUBLIC_ROUTES),
  },
  {
    // Sign-in at /login; a hotel's own sign-in page in development at
    // /h/{slug}/login (production: /login on the hotel's subdomain), where
    // only that hotel's staff may sign in. Same for forgot-password.
    matcher: onSiteOrPlatform('login'),
    title: 'Sign in',
    canActivate: [guestOnlyGuard],
    loadComponent: () => import('./features/auth/login/login').then((m) => m.Login),
  },
  {
    matcher: onSiteOrPlatform('forgot-password'),
    title: 'Forgot password',
    canActivate: [guestOnlyGuard],
    loadComponent: () =>
      import('./features/auth/forgot-password/forgot-password').then((m) => m.ForgotPassword),
  },
  {
    // A hotel's public site in development: /h/{slug}
    path: 'h/:slug',
    loadChildren: () => import('./features/public/public.routes').then((m) => m.PUBLIC_ROUTES),
  },
  {
    // Each role lands on its main screen; super_admin has no hotel bookings.
    path: '',
    pathMatch: 'full',
    redirectTo: () => {
      const auth = inject(AuthService);
      return auth.hasRole('super_admin') ? 'admin/hotels' : auth.hasRole('guest') ? 'account' : 'dashboard';
    },
  },
  // Placeholders until the content is provided (linked from the sign-in page).
  ...[
    { path: 'help', heading: 'Guides & Help', text: 'Guides for hotel staff are on their way. For help now, ask your hotel admin.' },
    { path: 'privacy', heading: 'Data Privacy', text: 'The data privacy notice is being prepared.' },
    { path: 'terms', heading: 'Terms of Use', text: 'The terms of use are being prepared.' },
  ].map(({ path, heading, text }) => ({
    path,
    title: heading,
    data: { heading, text },
    loadComponent: () => import('./features/info/info-page').then((m) => m.InfoPage),
  })),
  {
    path: 'change-password',
    title: 'Change password',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/auth/change-password/change-password').then((m) => m.ChangePassword),
  },
  {
    path: 'bookings',
    canActivate: [authGuard],
    data: { roles: ['guest', 'front_desk', 'hotel_admin', 'accounting'] },
    loadChildren: () => import('./features/bookings/bookings.routes').then((m) => m.BOOKINGS_ROUTES),
  },
  {
    path: 'dashboard',
    title: 'Dashboard',
    // guests (still allowed by roles, so old links work) go to /account
    canActivate: [authGuard, guestToAccountGuard],
    data: { roles: ['guest', 'front_desk', 'hotel_admin', 'accounting'] },
    loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard),
  },
  {
    path: 'rooms',
    title: 'Rooms',
    canActivate: [authGuard],
    data: { roles: ['hotel_admin', 'front_desk'] },
    loadComponent: () => import('./features/rooms/room-list/room-list').then((m) => m.RoomList),
  },
  {
    path: 'room-types',
    title: 'Room types & rates',
    canActivate: [authGuard],
    data: { roles: ['hotel_admin'] },
    loadComponent: () => import('./features/rooms/room-types/room-types').then((m) => m.RoomTypes),
  },
  {
    path: 'public-page',
    title: 'Public page',
    canActivate: [authGuard],
    canDeactivate: [confirmDiscardChanges],
    data: { roles: ['hotel_admin'] },
    loadComponent: () => import('./features/public-settings/public-page-settings').then((m) => m.PublicPageSettingsPage),
  },
  {
    path: 'outstanding',
    title: 'Outstanding balances',
    canActivate: [authGuard],
    data: { roles: ['hotel_admin', 'accounting'] },
    loadComponent: () => import('./features/outstanding/outstanding-list').then((m) => m.OutstandingList),
  },
  {
    path: 'profile',
    title: 'Your profile',
    canActivate: [authGuard],
    data: { roles: ['hotel_admin', 'front_desk', 'accounting'] },
    loadComponent: () => import('./features/profile/staff-profile').then((m) => m.StaffProfilePage),
  },
  {
    path: 'settings',
    title: 'Hotel settings',
    canActivate: [authGuard],
    data: { roles: ['hotel_admin'] },
    loadComponent: () => import('./features/hotel-settings/hotel-settings').then((m) => m.HotelSettingsPage),
  },
  {
    path: 'guests',
    title: 'Guests',
    canActivate: [authGuard],
    data: { roles: ['hotel_admin', 'front_desk'] },
    loadComponent: () => import('./features/guests/guest-list/guest-list').then((m) => m.GuestList),
  },
  {
    path: 'guests/:id',
    title: 'Guest',
    canActivate: [authGuard],
    data: { roles: ['hotel_admin', 'front_desk'] },
    canDeactivate: [confirmDiscardChanges],
    loadComponent: () => import('./features/guests/guest-detail/guest-detail').then((m) => m.GuestDetail),
  },
  {
    path: 'payments',
    title: 'Payments',
    canActivate: [authGuard],
    data: { roles: ['hotel_admin', 'accounting'] },
    loadComponent: () => import('./features/payments/payment-report').then((m) => m.PaymentReport),
  },
  {
    path: 'staff',
    title: 'Staff',
    canActivate: [authGuard],
    data: { roles: ['hotel_admin'] },
    loadComponent: () => import('./features/staff/staff-list').then((m) => m.StaffList),
  },
  {
    path: 'reviews',
    title: 'Reviews',
    canActivate: [authGuard],
    data: { roles: ['hotel_admin', 'front_desk'] },
    loadComponent: () => import('./features/reviews/reviews-page').then((m) => m.ReviewsPage),
  },
  {
    path: 'account',
    title: 'Your account',
    canActivate: [authGuard],
    data: { roles: ['guest'] },
    loadComponent: () => import('./features/account/guest-account-page').then((m) => m.GuestAccountPage),
  },
  {
    path: 'my-reviews',
    title: 'Reviews',
    canActivate: [authGuard],
    data: { roles: ['guest'] },
    loadComponent: () => import('./features/reviews/guest-reviews-page').then((m) => m.GuestReviewsPage),
  },
  {
    path: 'admin/reviews',
    title: 'Reviews',
    canActivate: [authGuard],
    data: { roles: ['super_admin'] },
    loadComponent: () => import('./features/reviews/review-moderation').then((m) => m.ReviewModeration),
  },
  {
    path: 'admin/hotels/:hotelId/staff',
    title: 'Hotel staff',
    canActivate: [authGuard],
    data: { roles: ['super_admin'] },
    loadComponent: () => import('./features/staff/staff-list').then((m) => m.StaffList),
  },
  {
    path: 'admin/hotels',
    title: 'Hotels',
    canActivate: [authGuard],
    data: { roles: ['super_admin'] },
    canDeactivate: [confirmDiscardChanges],
    loadComponent: () => import('./features/super-admin/hotel-admin').then((m) => m.HotelAdmin),
  },
  {
    // Public marketplace directory (platform.com); no login needed.
    path: 'hotels',
    title: 'Find a hotel',
    loadComponent: () => import('./features/directory/hotel-directory').then((m) => m.HotelDirectory),
  },
  {
    path: 'forbidden',
    title: 'Access denied',
    loadComponent: () => import('./features/errors/forbidden').then((m) => m.Forbidden),
  },
  {
    path: 'server-error',
    title: 'Something went wrong',
    loadComponent: () => import('./features/errors/server-error').then((m) => m.ServerError),
  },
  {
    path: '**',
    title: 'Page not found',
    loadComponent: () => import('./features/errors/not-found').then((m) => m.NotFound),
  },
];
