import { inject, Injectable } from '@angular/core';
import { PreloadingStrategy, Route } from '@angular/router';
import { Observable, of } from 'rxjs';

import { Role } from './models/api.models';
import { AuthService } from './services/auth.service';

/**
 * Preloads the lazy screens a signed-in staff user (hotel_admin, front_desk,
 * accounting, super_admin) may open: routes whose `data.roles` include their
 * role. Signed-out visitors and guests (public page, directory) download
 * nothing extra. The router runs this after every navigation, so the
 * redirect that follows sign-in starts it.
 */
@Injectable({ providedIn: 'root' })
export class StaffPreloading implements PreloadingStrategy {
  private readonly auth = inject(AuthService);

  preload(route: Route, load: () => Observable<unknown>): Observable<unknown> {
    const role = this.auth.user()?.role;
    const roles = route.data?.['roles'] as Role[] | undefined;
    return role && role !== 'guest' && roles?.includes(role) ? load() : of(null);
  }
}
