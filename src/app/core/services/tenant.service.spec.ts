import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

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
});
