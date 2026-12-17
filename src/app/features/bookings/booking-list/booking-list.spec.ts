import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, DeferBlockBehavior, DeferBlockState, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { BookingList } from './booking-list';

const EMPTY = { message: 'OK', data: { items: [], pagination: { page: 1, per_page: 20, total: 0 } } };

describe('BookingList', () => {
  let fixture: ComponentFixture<BookingList>;
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [BookingList],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
      // past table is @defer (on viewport): tests render it explicitly
      deferBlockBehavior: DeferBlockBehavior.Manual,
    }).compileComponents();

    fixture = TestBed.createComponent(BookingList);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    // chip counts load with every list
    for (const r of http.match('/api/bookings/counts')) {
      if (!r.cancelled) r.flush({ message: 'OK', data: { all: 0, today: 0, arriving: 0, in_house: 0, departing: 0, pending: 0 } });
    }
    http.verify();
  });

  const upcoming = (r: { url: string; params: { get(k: string): string | null } }) => r.url === '/api/bookings' && r.params.get('when') === 'upcoming';
  const past = (r: { url: string; params: { get(k: string): string | null } }) => r.url === '/api/bookings' && r.params.get('when') === 'past';

  it('loads bookings from the API and renders them', async () => {
    fixture.detectChanges();

    http.expectOne(past).flush(EMPTY);
    http.expectOne(upcoming).flush({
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
    // several rooms: one line, every number in the tooltip
    expect(text).toContain('2 rooms');
    expect((fixture.nativeElement as HTMLElement).querySelector('[title="101, 201"]')).not.toBeNull();
  });

  it('shows the API error message when loading fails', async () => {
    fixture.detectChanges();

    http.expectOne(upcoming).flush({ message: 'Forbidden', errors: {} }, { status: 403, statusText: 'Forbidden' });
    // the failed list cancels the past-bookings request
    expect(http.match(past).every((r) => r.cancelled)).toBe(true);

    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Forbidden');
  });

  it('asks the API for one page of today\'s arrivals instead of loading every stay', () => {
    fixture.detectChanges();
    http.expectOne(upcoming).flush(EMPTY);
    http.expectOne(past).flush(EMPTY);

    (fixture.componentInstance as unknown as { onChips(s: string[]): void }).onChips(['arriving']);

    const req = http.expectOne((r) => r.url === '/api/bookings');
    expect(req.request.params.get('arriving')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(req.request.params.get('per_page')).toBe('20');
    req.flush({ message: 'OK', data: { items: [], pagination: { page: 1, per_page: 20, total: 0 } } });
  });

  it('lists upcoming stays soonest first, then past and cancelled; cancelled totals are struck through', async () => {
    fixture.detectChanges();
    const row = (id: number, status: string, check_in: string) => ({
      id, hotel_id: 1, guest_id: 1, booked_by: null, check_in, check_out: '2027-02-01', adults: 1, children: 0,
      status, total_price: '1000.00', created_at: '', updated_at: '', guest_name: 'G' + id, guest_email: '', rooms: [],
    });
    const req = http.expectOne(upcoming);
    expect(req.request.params.get('page')).toBe('1');
    req.flush({ message: 'OK', data: { items: [row(1, 'confirmed', '2027-01-02')], pagination: { page: 1, per_page: 20, total: 1 } } });
    http.expectOne(past).flush({ message: 'OK', data: { items: [row(2, 'cancelled', '2026-11-02')], pagination: { page: 1, per_page: 20, total: 1 } } });

    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const pastSection = el.querySelector('section.past');
    expect(pastSection?.querySelector('h2')?.textContent).toContain('Past and cancelled');
    // below the fold: a same-size skeleton until the section scrolls into view
    expect(pastSection?.textContent).not.toContain('G2');
    expect(pastSection?.querySelectorAll('tbody tr').length).toBe(1);
    const [defer] = await fixture.getDeferBlocks();
    await defer.render(DeferBlockState.Complete);
    expect(pastSection?.textContent).toContain('G2');
    expect(pastSection?.querySelector('s.void')).not.toBeNull();
    expect(el.querySelector('app-table:not(section.past app-table)')?.textContent).toContain('G1');
  });

  it('shows an All chip and a count on each filter chip', async () => {
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const text = () => [...el.querySelectorAll('app-filter-chips .chip')].map((c) => c.textContent?.replace(/\s+/g, ' ').trim());
    // the row is there before the counts, with the same chips (no insertions later)
    expect(text()).toEqual(['All', 'Today', 'Arriving', 'In-house', 'Departing', 'Pending', 'Overdue']);

    http
      .expectOne('/api/bookings/counts')
      .flush({ message: 'OK', data: { all: 12, today: 5, arriving: 2, in_house: 3, departing: 1, pending: 4, overdue: 0 } });
    http.expectOne(upcoming).flush(EMPTY);
    http.expectOne(past).flush(EMPTY);
    await fixture.whenStable();

    expect(text()).toEqual(['All 12', 'Today 5', 'Arriving 2', 'In-house 3', 'Departing 1', 'Pending 4', 'Overdue 0']);
    // nothing overdue: the chip stays (no shift) but is dimmed and out of the tab order
    const overdue = [...el.querySelectorAll<HTMLElement>('app-filter-chips .chip')].at(-1)!;
    expect(overdue.classList).toContain('dim');
    expect(overdue.getAttribute('tabindex')).toBe('-1');
  });
});
