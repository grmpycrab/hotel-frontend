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

  const roles = route.data['roles'] as Role[] | undefined;
  if (roles?.length && !auth.hasRole(...roles)) {
    // TODO(README item 5): route to the 403 page once it's wired in.
    return router.createUrlTree(['/']);
  }

  return true;
};

/** Keeps signed-in users away from /login. */
export const guestOnlyGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.isAuthenticated() ? inject(Router).createUrlTree(['/']) : true;
};
