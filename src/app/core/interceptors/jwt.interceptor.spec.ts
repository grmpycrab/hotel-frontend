import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { AuthService } from '../services/auth.service';
import { jwtInterceptor } from './jwt.interceptor';

describe('jwtInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let auth: AuthService;

  const signIn = () => {
    auth.login('desk@seaside.test', 'secret').subscribe();
    httpMock.expectOne('/api/auth/login').flush({
      message: 'Login successful',
      data: {
        token: 'test-token',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: 3, username: 'SEA-FD-001', name: 'Desk', email: 'desk@seaside.test', role: 'front_desk', hotel_id: 1, must_change_password: false },
      },
    });
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([jwtInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it("names the hotel of a hotel sign-in (X-Innora-Site) on every API request; none on the platform", () => {
    signIn();
    http.get('/api/bookings').subscribe();
    expect(httpMock.expectOne('/api/bookings').request.headers.has('X-Innora-Site')).toBe(false);

    auth.login('SEA-FD-001', 'secret', undefined, 'seaside').subscribe();
    const login = httpMock.expectOne('/api/auth/login');
    expect(login.request.body).toEqual({ login: 'SEA-FD-001', password: 'secret', site: 'seaside' });
    login.flush({
      message: 'Login successful',
      data: {
        token: 'site-token',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: 3, username: 'SEA-FD-001', name: 'Desk', email: null, role: 'front_desk', hotel_id: 1, must_change_password: false },
      },
    });
    http.get('/api/bookings').subscribe();
    expect(httpMock.expectOne('/api/bookings').request.headers.get('X-Innora-Site')).toBe('seaside');
    expect(auth.loginPath()).toBe('/h/seaside/login');
  });

  it('adds the bearer token to API requests', () => {
    signIn();
    http.get('/api/bookings').subscribe();
    expect(httpMock.expectOne('/api/bookings').request.headers.get('Authorization')).toBe(
      'Bearer test-token',
    );
  });

  it('does not send the token to other origins', () => {
    signIn();
    http.get('https://example.com/api/x').subscribe();
    expect(httpMock.expectOne('https://example.com/api/x').request.headers.has('Authorization')).toBe(false);
  });

  it('sends no header when signed out', () => {
    http.get('/api/rooms').subscribe({ error: () => undefined });
    expect(httpMock.expectOne('/api/rooms').request.headers.has('Authorization')).toBe(false);
  });

  it('signs out and goes to /login on a 401', () => {
    signIn();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    http.get('/api/bookings').subscribe({ error: () => undefined });
    httpMock.expectOne('/api/bookings').flush({ message: 'Token expired' }, { status: 401, statusText: 'Unauthorized' });

    expect(auth.isAuthenticated()).toBe(false);
    expect(localStorage.getItem('hotel-auth')).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login'], {
      queryParams: expect.objectContaining({ reason: 'Token expired' }),
    });
  });

  it('does not redirect for a 401 on a request sent while signed out', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    http.get('/api/hotel').subscribe({ error: () => undefined });
    httpMock
      .expectOne('/api/hotel')
      .flush({ message: 'Missing or malformed Authorization header' }, { status: 401, statusText: 'Unauthorized' });
    expect(navigate).not.toHaveBeenCalled();
  });

  it('handles only the first of two 401s for the same session', () => {
    signIn();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    http.get('/api/staff').subscribe({ error: () => undefined });
    http.get('/api/hotel').subscribe({ error: () => undefined });
    httpMock.expectOne('/api/staff').flush({ message: 'Token expired' }, { status: 401, statusText: 'Unauthorized' });
    httpMock.expectOne('/api/hotel').flush({ message: 'Token expired' }, { status: 401, statusText: 'Unauthorized' });
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('never uses the login page as the return address', () => {
    signIn();
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'url', 'get').mockReturnValue('/login?returnUrl=%2Fstaff');
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    http.get('/api/bookings').subscribe({ error: () => undefined });
    httpMock.expectOne('/api/bookings').flush({ message: 'Token expired' }, { status: 401, statusText: 'Unauthorized' });
    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: { returnUrl: undefined, reason: 'Token expired' } });
  });

  it('leaves the session alone when login itself returns 401', () => {
    auth.login('x@y.test', 'wrong').subscribe({ error: () => undefined });
    httpMock.expectOne('/api/auth/login').flush({ message: 'Invalid credentials' }, { status: 401, statusText: 'Unauthorized' });
    expect(auth.isAuthenticated()).toBe(false);
  });
});
