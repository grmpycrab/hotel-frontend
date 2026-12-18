import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { loginMemory } from '../utils/login-memory';
import { AuthService } from './auth.service';
import { TenantService } from './tenant.service';

describe('TenantService', () => {
  let httpMock: HttpTestingController;
  let auth: AuthService;

  const signIn = (mustChange: boolean, extra: Record<string, unknown> = {}) => {
    auth.login('SEA-FD-001', 'secret').subscribe();
    httpMock.expectOne('/api/auth/login').flush({
      message: 'OK',
      data: {
        token: 't',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: 3, username: 'SEA-FD-001', name: 'Desk', email: null, role: 'front_desk', hotel_id: 1, must_change_password: mustChange, ...extra },
      },
    });
    TestBed.tick();
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    TestBed.inject(TenantService);
  });

  afterEach(() => httpMock.verify());

  it('loads the hotel for a signed-in staff member', () => {
    signIn(false);
    httpMock.expectOne('/api/hotel').flush({ message: 'OK', data: { id: 1, name: 'Seaside' } });
  });

  it('waits for the password change before loading the hotel (the API answers 403 until then)', () => {
    signIn(true);
    httpMock.expectNone('/api/hotel');
  });

  it("remembers a staff member's hotel logo for the sign-in page", () => {
    signIn(false);
    httpMock.expectOne('/api/hotel').flush({ message: 'OK', data: { id: 1, name: 'Seaside', logo_url: '/uploads/seaside.png' } });
    expect(loginMemory.hotelLogo()).toBe('/uploads/seaside.png');
  });

  it("doesn't change it for a guest", () => {
    loginMemory.setHotelLogo('/uploads/kept.png');
    signIn(false, { role: 'guest' });
    httpMock.expectOne('/api/hotel').flush({ message: 'OK', data: { id: 1, name: 'Seaside', logo_url: '/uploads/seaside.png' } });
    expect(loginMemory.hotelLogo()).toBe('/uploads/kept.png');
  });

  it("doesn't change it while a super admin previews a hotel", () => {
    loginMemory.setHotelLogo('/uploads/kept.png');
    signIn(false, { previewing: { role: 'front_desk', hotel_id: 1, hotel_name: 'Seaside' } });
    httpMock.expectOne('/api/hotel').flush({ message: 'OK', data: { id: 1, name: 'Seaside', logo_url: '/uploads/seaside.png' } });
    expect(loginMemory.hotelLogo()).toBe('/uploads/kept.png');
  });
});
