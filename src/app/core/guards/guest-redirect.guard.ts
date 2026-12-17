import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { catchError, map, Observable, of } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { ApiResponse, TenantHotel } from '../models/api.models';
import { AuthService } from '../services/auth.service';
import { PublicSiteService } from '../services/public-site.service';
import { TenantService } from '../services/tenant.service';

/** Guests have no staff dashboard: their home in the app is /account. */
export const guestToAccountGuard: CanActivateFn = () =>
  inject(AuthService).hasRole('guest') ? inject(Router).createUrlTree(['/account']) : true;

/**
 * Guests book on the hotel's public page (POST /bookings is staff only), so
 * /bookings/new sends them there: /h/{slug} in development, the hotel's
 * subdomain in production (a full page load). When the hotel has no live
 * public page they land on their bookings list.
 */
export const guestToPublicPageGuard: CanActivateFn = (): boolean | UrlTree | Observable<boolean | UrlTree> => {
  if (!inject(AuthService).hasRole('guest')) return true;

  const router = inject(Router);
  const site = inject(PublicSiteService);
  const go = (slug: string | null | undefined): boolean | UrlTree => {
    if (!slug) return router.createUrlTree(['/bookings']);
    const url = site.hotelPageUrl(slug);
    if (/^https?:\/\//.test(url)) {
      location.assign(url);
      return false;
    }
    return router.parseUrl(url);
  };

  const loaded = inject(TenantService).hotel();
  if (loaded) return go(loaded.public_slug);

  return inject(HttpClient)
    .get<ApiResponse<TenantHotel>>(`${inject(API_BASE_URL)}/hotel`)
    .pipe(
      map((res) => go(res.data.public_slug)),
      catchError(() => of(router.createUrlTree(['/bookings']))),
    );
};
