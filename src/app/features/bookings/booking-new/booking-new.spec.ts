import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { BookingNew } from './booking-new';

const room = (id: number, type: number, name: string, capacity: number, rate: string) => ({
  id,
  room_number: String(id),
  room_type_id: type,
  room_type_name: name,
  capacity,
  base_rate: rate,
  status: 'available',
});

describe('New booking, stay and room', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.setItem(
      'hotel-auth',
      JSON.stringify({
        token: 't',
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
        user: { id: 1, username: 'X', name: 'Desk', email: null, role: 'front_desk', hotel_id: 1, must_change_password: false },
      }),
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  function render() {
    // availability is debounced: drive the debounce with fake time, never a real wait
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      imports: [BookingNew],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(BookingNew);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    vi.advanceTimersByTime(300);
    const req = http.expectOne((r) => r.url === '/api/rooms/available');
    expect(req.request.params.get('check_out')).not.toBe(req.request.params.get('check_in'));
    req.flush({
      message: 'OK',
      data: [room(201, 2, 'Deluxe', 3, '4000.00'), room(101, 1, 'Standard', 2, '2500.00'), room(102, 1, 'Standard', 2, '2500.00')],
    });
    for (const r of http.match(() => true)) if (!r.cancelled) r.flush({ message: 'OK', data: [] });
    fixture.detectChanges();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return fixture.componentInstance as any;
  }

  it('groups free rooms by type, cheapest first, and starts tonight', () => {
    const c = render();
    expect(c.offers().map((o: { name: string; rooms: unknown[] }) => [o.name, o.rooms.length])).toEqual([
      ['Standard', 2],
      ['Deluxe', 1],
    ]);
    expect(c.nights()).toBe(1);
    expect(c.checkIn()).toBe(c.today);
  });

  it('keeps Continue disabled with a reason until the rooms sleep everyone', () => {
    const c = render();
    expect(c.stayBlocked()).toBe('Add at least one room.');

    c.adults.set(3);
    c.setPick(c.offers()[0], 1);
    expect(c.stayBlocked()).toBe('These rooms sleep 2; the booking is for 3 guests. Add a room.');

    c.setPick(c.offers()[0], 2); // two Standard rooms: 101 and 102
    expect(c.stayBlocked()).toBeNull();
    expect(c.selectedRooms().map((r: { id: number }) => r.id)).toEqual([101, 102]);
    expect(c.estimate()).toBe(5000);
    expect(c.guestsText()).toBe('3 adults');
  });
});
