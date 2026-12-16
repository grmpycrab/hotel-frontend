import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { BookingList } from './booking-list';

describe('BookingList', () => {
  let fixture: ComponentFixture<BookingList>;
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [BookingList],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(BookingList);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads bookings from the API and renders them', async () => {
    fixture.detectChanges();

    http.expectOne((r) => r.url === '/api/bookings').flush({
      message: 'OK',
      data: {
        items: [
          {
            id: 7, hotel_id: 1, guest_id: 1, booked_by: null,
            check_in: '2027-01-05', check_out: '2027-01-08', adults: 2, children: 0,
            status: 'pending', total_price: '17100.00', notes: null,
            created_at: '', updated_at: '', guest_name: 'Ana Guest', guest_email: 'ana@guest.test',
            rooms: [
              { room_id: 1, room_number: '101', room_type_id: 1, room_type_name: 'Standard', price: '7500.00' },
              { room_id: 3, room_number: '201', room_type_id: 2, room_type_name: 'Deluxe', price: '9600.00' },
            ],
          },
        ],
        pagination: { page: 1, per_page: 20, total: 1 },
      },
    });

    await fixture.whenStable();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Ana Guest');
    expect(text).toContain('101, 201');
  });

  it('shows the API error message when loading fails', async () => {
    fixture.detectChanges();

    http
      .expectOne((r) => r.url === '/api/bookings')
      .flush({ message: 'Forbidden', errors: {} }, { status: 403, statusText: 'Forbidden' });

    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Forbidden');
  });

  it('asks the API for one page of today\'s arrivals instead of loading every stay', () => {
    fixture.detectChanges();
    http.expectOne((r) => r.url === '/api/bookings').flush({ message: 'OK', data: { items: [], pagination: { page: 1, per_page: 20, total: 0 } } });

    (fixture.componentInstance as unknown as { onChips(s: string[]): void }).onChips(['arriving']);

    const req = http.expectOne((r) => r.url === '/api/bookings');
    expect(req.request.params.get('arriving')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(req.request.params.get('per_page')).toBe('20');
    req.flush({ message: 'OK', data: { items: [], pagination: { page: 1, per_page: 20, total: 0 } } });
  });
});
