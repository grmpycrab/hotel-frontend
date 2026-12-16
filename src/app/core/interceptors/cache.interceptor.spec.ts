import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AuthService } from '../services/auth.service';
import { cacheInterceptor } from './cache.interceptor';

describe('cacheInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let auth: AuthService;

  const signIn = (id: number, hotelId: number, token: string) => {
    auth.login('x', 'secret').subscribe();
    httpMock.expectOne('/api/auth/login').flush({
      message: 'OK',
      data: {
        token,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id, username: 'U', name: 'U', email: 'u@x.test', role: 'hotel_admin', hotel_id: hotelId, must_change_password: false },
      },
    });
  };

  /** subscribes, answers the request if one goes out, and returns every value emitted */
  const get = (url: string, answer?: unknown): unknown[] => {
    const seen: unknown[] = [];
    http.get(url).subscribe((v) => seen.push(v));
    if (answer !== undefined) httpMock.expectOne(url).flush(answer);
    return seen;
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(withInterceptors([cacheInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    signIn(2, 1, 'token-a');
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('shows a cached list at once, then the fresh one (stale-while-revalidate)', () => {
    get('/api/bookings?page=1', { v: 1 });
    const seen: unknown[] = [];
    http.get('/api/bookings?page=1').subscribe((v) => seen.push(v));
    expect(seen).toEqual([{ v: 1 }]);
    httpMock.expectOne('/api/bookings?page=1').flush({ v: 2 });
    expect(seen).toEqual([{ v: 1 }, { v: 2 }]);
  });

  it('keys entries by query string', () => {
    get('/api/bookings?page=1', { v: 1 });
    expect(get('/api/bookings?page=2', { v: 2 })).toEqual([{ v: 2 }]);
  });

  it('reuses session data inside the TTL and asks again after it', () => {
    vi.useFakeTimers();
    try {
      get('/api/room-types', { v: 1 });
      expect(get('/api/room-types')).toEqual([{ v: 1 }]); // no request
      vi.advanceTimersByTime(10 * 60_000 + 1);
      expect(get('/api/room-types', { v: 2 })).toEqual([{ v: 2 }]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('empties the cache after a successful write', () => {
    get('/api/room-types', { v: 1 });
    http.post('/api/rooms', {}).subscribe();
    httpMock.expectOne('/api/rooms').flush({});
    expect(get('/api/room-types', { v: 2 })).toEqual([{ v: 2 }]);
  });

  it('keeps the cache after a failed write', () => {
    get('/api/room-types', { v: 1 });
    http.post('/api/rooms', {}).subscribe({ error: () => undefined });
    httpMock.expectOne('/api/rooms').flush({}, { status: 422, statusText: 'Unprocessable' });
    expect(get('/api/room-types')).toEqual([{ v: 1 }]);
  });

  it('never shows one user\'s data to the next user', () => {
    get('/api/room-types', { v: 'a' });
    auth.logout();
    signIn(3, 1, 'token-b');
    expect(get('/api/room-types', { v: 'b' })).toEqual([{ v: 'b' }]);
  });

  it('starts empty after a hotel or role switch (new token)', () => {
    get('/api/bookings', { v: 'hotel 1' });
    signIn(2, 2, 'token-c');
    expect(get('/api/bookings', { v: 'hotel 2' })).toEqual([{ v: 'hotel 2' }]);
  });

  it('does not cache details, payments or public pages', () => {
    for (const url of ['/api/bookings/5', '/api/payments?from=a&to=b', '/api/public/hotels/x']) {
      get(url, { v: 1 });
      expect(get(url, { v: 2 })).toEqual([{ v: 2 }]);
    }
  });
});
