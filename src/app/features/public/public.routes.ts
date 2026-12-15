import { Routes } from '@angular/router';

import { PublicLayout } from './public-layout';

/**
 * A hotel's public site. Mounted at /h/:slug in development and at the
 * root of the hotel's subdomain in production (see app.routes.ts and
 * PublicSiteService). Lazy-loaded: no admin code on these pages.
 */
export const PUBLIC_ROUTES: Routes = [
  {
    path: '',
    component: PublicLayout,
    children: [
      { path: '', loadComponent: () => import('./hotel-page').then((m) => m.HotelPage) },
      { path: 'checkout', title: 'Checkout', loadComponent: () => import('./checkout').then((m) => m.Checkout) },
      {
        path: 'booking/:reference',
        title: 'Booking received',
        loadComponent: () => import('./confirmation').then((m) => m.Confirmation),
      },
      { path: '**', redirectTo: '' },
    ],
  },
];
