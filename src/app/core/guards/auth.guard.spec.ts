import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';

import { AuthUser } from '../models/api.models';
import { authGuard } from './auth.guard';

function signIn(user: Partial<AuthUser>): void {
  localStorage.setItem(
    'hotel-auth',
    JSON.stringify({
      token: 't',
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
      user: { id: 3, username: 'SEA-FD-001', name: 'Desk', email: null, role: 'front_desk', hotel_id: 1, must_change_password: false, ...user },
    }),
  );
}

function run(url: string, roles?: string[]): boolean | UrlTree {
  const route = { data: roles ? { roles } : {} } as unknown as ActivatedRouteSnapshot;
  return TestBed.runInInjectionContext(() => authGuard(route, { url } as RouterStateSnapshot)) as boolean | UrlTree;
}

describe('authGuard', () => {
  afterEach(() => localStorage.clear());

  const path = (result: boolean | UrlTree) => (result instanceof UrlTree ? TestBed.inject(Router).serializeUrl(result) : result);

  it('sends accounts with a temporary password to /change-password', () => {
    signIn({ must_change_password: true });
    expect(path(run('/bookings'))).toBe('/change-password');
  });

  it('lets them open /change-password itself', () => {
    signIn({ must_change_password: true });
    expect(run('/change-password')).toBe(true);
  });

  it('allows normal accounts with the right role', () => {
    signIn({});
    expect(run('/bookings', ['front_desk'])).toBe(true);
  });
});
