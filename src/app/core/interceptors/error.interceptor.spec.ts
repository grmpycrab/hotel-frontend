import { HttpClient, HttpContext, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { AuthService } from '../services/auth.service';
import { errorInterceptor, QUIET_ERRORS } from './error.interceptor';

describe('errorInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let navigate: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  });

  afterEach(() => httpMock.verify());

  const fail = (url: string, status: number) => {
    http.get(url).subscribe({ error: () => undefined });
    httpMock.expectOne(url).flush({ message: 'x', errors: {} }, { status, statusText: 'x' });
  };

  it('shows the 403 page when the API forbids a request', () => {
    fail('/api/rooms', 403);
    expect(navigate).toHaveBeenCalledWith(['/forbidden'], { skipLocationChange: true });
  });

  it("signs out with a message when the token belongs to another hotel than this address's", () => {
    const auth = TestBed.inject(AuthService);
    vi.spyOn(auth, 'isAuthenticated').mockReturnValue(true);
    const logout = vi.spyOn(auth, 'logout').mockImplementation(() => undefined);
    http.get('/api/hotel', { context: new HttpContext().set(QUIET_ERRORS, true) }).subscribe({ error: () => undefined });
    httpMock
      .expectOne('/api/hotel')
      .flush({ message: 'This account belongs to another hotel.', errors: { code: 'wrong_hotel' } }, { status: 403, statusText: 'x' });
    expect(logout).toHaveBeenCalledWith({ redirect: true, reason: 'This account belongs to another hotel.' });
    expect(navigate).not.toHaveBeenCalledWith(['/forbidden'], expect.anything());
  });

  it('leaves the read-only role-preview 403 to the screen', () => {
    http.post('/api/bookings', {}).subscribe({ error: () => undefined });
    httpMock
      .expectOne('/api/bookings')
      .flush({ message: 'Preview mode is read-only', errors: { preview: 'read-only' } }, { status: 403, statusText: 'x' });
    expect(navigate).not.toHaveBeenCalled();
  });

    it('shows the 500 page on server errors', () => {
    fail('/api/rooms', 503);
    expect(navigate).toHaveBeenCalledWith(['/server-error'], { skipLocationChange: true });
  });

  it('leaves ordinary API answers to the screen', () => {
    for (const status of [401, 404, 409, 422]) fail('/api/bookings', status);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('does not redirect for a 403 from login (form shows the message)', () => {
    http.post('/api/auth/login', {}).subscribe({ error: () => undefined });
    httpMock.expectOne('/api/auth/login').flush({ message: 'inactive' }, { status: 403, statusText: 'x' });
    expect(navigate).not.toHaveBeenCalled();
  });

  it('leaves QUIET_ERRORS requests (background widgets) to the caller', () => {
    http.get('/api/notifications/unread-count', { context: new HttpContext().set(QUIET_ERRORS, true) }).subscribe({ error: () => undefined });
    httpMock.expectOne('/api/notifications/unread-count').flush({ message: 'x' }, { status: 500, statusText: 'x' });
    expect(navigate).not.toHaveBeenCalled();
  });

  it('ignores non-API URLs', () => {
    fail('https://cdn.example.com/x.json', 500);
    expect(navigate).not.toHaveBeenCalled();
  });
});
