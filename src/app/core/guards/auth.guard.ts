import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { Role } from '../models/api.models';
import { AuthService } from '../services/auth.service';

/**
 * Route guard: requires a signed-in user, and optionally one of the roles in
 * the route's `data.roles`. This only hides screens; the API enforces the
 * same rules on every request.
 *
 *   { path: 'rooms', canActivate: [authGuard], data: { roles: ['hotel_admin'] } }
 */
export const authGuard: CanActivateFn = (route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (!auth.isAuthenticated()) {
    return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  }

  // New or reset accounts must set their own password first; the API blocks everything else anyway.
  if (auth.mustChangePassword() && !state.url.startsWith('/change-password')) {
    return router.createUrlTree(['/change-password']);
  }

  const roles = route.data['roles'] as Role[] | undefined;
  if (roles?.length && !auth.hasRole(...roles)) {
    return router.createUrlTree(['/forbidden']);
  }

  return true;
};

/** Keeps signed-in users away from /login. */
export const guestOnlyGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.isAuthenticated() ? inject(Router).createUrlTree(['/']) : true;
};
