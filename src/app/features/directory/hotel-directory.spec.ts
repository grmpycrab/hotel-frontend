import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { DirectoryHotel, DirectoryResult } from '../../core/models/api.models';
import { roundCoordinate } from '../../core/services/directory.service';
import { HotelDirectory } from './hotel-directory';

const hotel = (over: Partial<DirectoryHotel>): DirectoryHotel => ({
  name: 'Seaside Grand',
  subdomain: 'seaside',
  logo_url: null,
  theme_color: '#0e7490',
  city: 'Cebu',
  country: 'Philippines',
  currency: 'PHP',
  rating_avg: 4.6,
  rating_count: 38,
  from_rate: 2500,
  cover: null,
  distance_km: null,
  amenities: ['Pool', 'Free wifi'],
  ...over,
});

const result = (items: DirectoryHotel[]): { message: string; data: DirectoryResult } => ({
  message: 'OK',
  data: {
    items,
    pagination: { page: 1, per_page: 20, total: items.length },
    amenities: [{ code: 'pool', name: 'Swimming pool' }],
  },
});

describe('Hotel directory', () => {
  let http: HttpTestingController;
  let getPosition: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    getPosition = vi.fn();
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition: getPosition } });
    TestBed.configureTestingModule({
      imports: [HotelDirectory],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => http.verify());

  function render() {
    const fixture = TestBed.createComponent(HotelDirectory);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    return fixture;
  }

  it('never asks for a location on load, and the first search sends none', () => {
    const fixture = render();
    const req = http.expectOne((r) => r.url.endsWith('/directory/hotels'));
    expect(req.request.params.has('lat')).toBe(false);
    expect(getPosition).not.toHaveBeenCalled();
    req.flush(result([hotel({}), hotel({ name: 'Mountain Lodge', subdomain: 'mountain', rating_avg: null, rating_count: 0 })]));
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const cards = el.querySelectorAll('.list .card');
    expect(cards.length).toBe(2);
    expect(cards[0].textContent).toContain('₱2,500');
    expect(cards[0].textContent).not.toContain('PHP');
    expect(cards[1].textContent).toContain('New · no reviews yet');
    // Nearest is offered only once a location is shared
    expect(el.textContent).not.toContain('Nearest');
  });

  it('Near me: sends the position rounded to ~1 km with that request only, sorted nearest', () => {
    const fixture = render();
    http.expectOne((r) => r.url.endsWith('/directory/hotels')).flush(result([hotel({})]));
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('.near') as HTMLButtonElement).click();
    expect(getPosition).toHaveBeenCalledTimes(1);
    const [onSuccess] = getPosition.mock.calls[0];
    onSuccess({ coords: { latitude: 7.073149, longitude: 125.612839 } });

    const req = http.expectOne((r) => r.url.endsWith('/directory/hotels'));
    expect(req.request.params.get('lat')).toBe('7.07');
    expect(req.request.params.get('lng')).toBe('125.61');
    expect(req.request.params.get('sort')).toBe('nearest');
    req.flush(result([hotel({ distance_km: 3.2 })]));
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Cebu · 3.2 km away');
    expect(el.textContent).toContain('1 hotel near you');
    // never in the URL
    expect(location.search).not.toContain('lat');
  });

  it('denied location: a friendly message, city search still works', async () => {
    const fixture = render();
    http.expectOne((r) => r.url.endsWith('/directory/hotels')).flush(result([hotel({})]));
    await fixture.whenStable(); // ngModel registers its control asynchronously
    (fixture.nativeElement.querySelector('.near') as HTMLButtonElement).click();
    const [, onError] = getPosition.mock.calls[0];
    onError({ code: 1, PERMISSION_DENIED: 1, TIMEOUT: 3 });
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Search by city instead');
    http.expectNone((r) => r.url.endsWith('/directory/hotels'));

    const input = el.querySelector('input[type="search"]') as HTMLInputElement;
    input.value = 'Cebu';
    input.dispatchEvent(new Event('input'));
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    const req = http.expectOne((r) => r.url.endsWith('/directory/hotels'));
    expect(req.request.params.get('q')).toBe('Cebu');
    expect(req.request.params.has('lat')).toBe(false);
    req.flush(result([]));
  });

  it('shows the error state with retry, and the empty state with no results', () => {
    const fixture = render();
    http.expectOne((r) => r.url.endsWith('/directory/hotels')).flush({ message: 'x' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('app-error-state')).not.toBeNull();

    (el.querySelector('app-error-state button') as HTMLButtonElement).click();
    http.expectOne((r) => r.url.endsWith('/directory/hotels')).flush(result([]));
    fixture.detectChanges();
    expect(el.querySelector('app-empty-state')?.textContent).toContain('No hotels match');
  });

  it('rate limited (429): says "Too many searches", whatever the body says', () => {
    const fixture = render();
    // e.g. a proxy's own 429 page, no JSON message
    http.expectOne((r) => r.url.endsWith('/directory/hotels')).flush('<html>429</html>', { status: 429, statusText: 'Too Many Requests' });
    fixture.detectChanges();
    const alert = (fixture.nativeElement as HTMLElement).querySelector('app-error-state');
    expect(alert?.textContent).toContain('Too many searches, try again in a moment.');
  });

  it('rounds coordinates to two decimals (about 1 km)', () => {
    expect(roundCoordinate(14.599512)).toBe(14.6);
    expect(roundCoordinate(-33.868819)).toBe(-33.87);
  });
});
