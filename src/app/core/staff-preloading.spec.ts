import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Route } from '@angular/router';
import { firstValueFrom, of } from 'rxjs';

import { Role } from './models/api.models';
import { AuthService } from './services/auth.service';
import { StaffPreloading } from './staff-preloading';

describe('StaffPreloading', () => {
  let strategy: StaffPreloading;
  let httpMock: HttpTestingController;

  const signIn = (role: Role) => {
    TestBed.inject(AuthService).login('x', 'secret').subscribe();
    httpMock.expectOne('/api/auth/login').flush({
      message: 'OK',
      data: {
        token: 't',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: 2, username: 'U', name: 'U', email: 'u@x.test', role, hotel_id: 1, must_change_password: false },
      },
    });
  };

  /** true if the strategy asked for the route's code */
  const preloads = async (route: Route) => {
    let loaded = false;
    await firstValueFrom(strategy.preload(route, () => ((loaded = true), of(null))));
    return loaded;
  };

  const rooms: Route = { path: 'rooms', data: { roles: ['hotel_admin', 'front_desk'] } };
  const payments: Route = { path: 'payments', data: { roles: ['hotel_admin', 'accounting'] } };
  const bookings: Route = { path: 'bookings', data: { roles: ['guest', 'front_desk', 'hotel_admin', 'accounting'] } };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    strategy = TestBed.inject(StaffPreloading);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => localStorage.clear());

  it('preloads nothing before sign-in', async () => {
    expect(await preloads(rooms)).toBe(false);
    expect(await preloads({ path: 'hotels' })).toBe(false);
  });

  it('preloads nothing for a guest, not even screens guests may open', async () => {
    signIn('guest');
    expect(await preloads(bookings)).toBe(false);
  });

  it("preloads only the screens a staff user's role may open", async () => {
    signIn('front_desk');
    expect(await preloads(rooms)).toBe(true);
    expect(await preloads(bookings)).toBe(true);
    expect(await preloads(payments)).toBe(false);
    expect(await preloads({ path: 'hotels' })).toBe(false);
  });
});
