import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Dashboard } from './dashboard';

/** Signs in as `role` at hotel 1 (the stored session AuthService reads). */
function signIn(role: string): void {
  localStorage.setItem(
    'hotel-auth',
    JSON.stringify({
      token: 't',
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
      user: { id: 1, username: 'X', name: 'Ann Reyes', email: null, role, hotel_id: 1, must_change_password: false },
    }),
  );
}

const DAYS = ['10', '11', '12', '13', '14', '15', '16'].map((d) => ({ day: `2026-12-${d}`, net: '1000.00' }));

describe('Dashboard by role', () => {
  let http: HttpTestingController;

  beforeEach(() => localStorage.clear());
  afterEach(() => {
    // the tenant's hotel loads alongside; answering it is not what these tests check
    for (const r of http.match(() => true)) if (!r.cancelled) r.flush({ message: 'OK', data: null });
  });

  function render(role: string, data: object) {
    signIn(role);
    TestBed.configureTestingModule({
      imports: [Dashboard],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(Dashboard);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('/api/dashboard').flush({ message: 'OK', data: { today: '2026-12-16', activity: [], ...data } });
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).querySelectorAll('app-kpi-card .label');
  }

  it('accounting sees money: unpaid checkouts first, then today, this week, outstanding, refunds', () => {
    const labels = render('accounting', {
      revenue: { days: DAYS, payments_today: 2 },
      money: {
        week: { from: '2026-12-14', received: '5000.00', refunded: '500.00', net: '4500.00', payments: 4 },
        outstanding: { bookings: 3, amount: '12000.00' },
        unpaid_checkouts: { bookings: 2, amount: '7500.00' },
      },
    });
    expect([...labels].map((l) => l.textContent?.trim())).toEqual(['Needs action', 'Revenue today', 'This week', 'Outstanding', 'Refunds this week']);
    const card = labels[0].closest('app-kpi-card')!;
    expect(card.textContent).toContain('2 unpaid checkouts');
    expect(card.textContent).toContain('₱7,500');
  });

  it('front desk sees today: arrivals, departures, in house (no revenue, no occupancy trend)', () => {
    const labels = render('front_desk', {
      counts: { arrivals_pending: 1, arrivals_done: 1, departures_pending: 0, departures_done: 1, overdue: 0, pending_total: 0, sellable_rooms: 10 },
      occupancy: DAYS.map((d) => ({ night: d.day, booked: 3 })),
      rooms: [],
      stays: [{ id: 1, check_in: '2026-12-15', check_out: '2026-12-17', status: 'checked_in', guest_name: 'A', rooms: [] }],
    });
    const shown = [...labels].map((l) => l.textContent?.trim());
    // fixed order (no reordering when the data arrives): Needs action first, then today
    expect(shown.slice(0, 4)).toEqual(['Needs action', 'Arrivals today', 'Departures today', 'In house']);
    expect(shown).not.toContain('Revenue today');
    expect(shown).not.toContain('Occupancy tonight');
  });
});
