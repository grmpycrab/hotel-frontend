import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { firstValueFrom, isObservable, Observable } from 'rxjs';

import { AuthUser } from '../models/api.models';
import { guestToAccountGuard, guestToPublicPageGuard } from './guest-redirect.guard';

function signIn(user: Partial<AuthUser>): void {
  localStorage.setItem(
    'hotel-auth',
    JSON.stringify({
      token: 't',
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
      user: { id: 9, username: null, name: 'Ana', email: 'ana@x.test', role: 'guest', hotel_id: 1, must_change_password: false, ...user },
    }),
  );
}

type Result = boolean | UrlTree | Observable<boolean | UrlTree>;
const run = (guard: typeof guestToAccountGuard): Result =>
  TestBed.runInInjectionContext(() => guard({} as ActivatedRouteSnapshot, { url: '/' } as RouterStateSnapshot)) as Result;
const path = (r: boolean | UrlTree) => (r instanceof UrlTree ? TestBed.inject(Router).serializeUrl(r) : r);

describe('guest redirect guards', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] }));
  afterEach(() => localStorage.clear());

  it('sends guests from /dashboard to /account', () => {
    signIn({});
    expect(path(run(guestToAccountGuard) as UrlTree)).toBe('/account');
  });

  it('lets staff open /dashboard and /bookings/new', () => {
    signIn({ role: 'front_desk' });
    expect(run(guestToAccountGuard)).toBe(true);
    expect(run(guestToPublicPageGuard)).toBe(true);
  });

  it("sends guests from /bookings/new to their hotel's public page", async () => {
    signIn({});
    const result = run(guestToPublicPageGuard);
    const http = TestBed.inject(HttpTestingController);
    // TenantService may load /hotel too; answer every request for it
    const answer = firstValueFrom(result as Observable<boolean | UrlTree>);
    http.match((r) => r.url.endsWith('/hotel')).forEach((req) => req.flush({ data: { id: 1, public_slug: 'seaside' } }));
    expect(isObservable(result) || result instanceof UrlTree).toBe(true);
    expect(path(await answer)).toBe('/h/seaside');
  });

  it('sends guests to their bookings when the hotel has no live public page', async () => {
    signIn({});
    const answer = firstValueFrom(run(guestToPublicPageGuard) as Observable<boolean | UrlTree>);
    TestBed.inject(HttpTestingController).match((r) => r.url.endsWith('/hotel')).forEach((req) => req.flush({ data: { id: 1, public_slug: null } }));
    expect(path(await answer)).toBe('/bookings');
  });
});
